// @vitest-environment jsdom
import {
  act,
  cloneElement,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getRenderElementId,
  useSyncedRenderElementId,
  type SyncedRenderElementIdResult,
} from "@/lib/render-element-id"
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

  it("extracts non-empty static ids from element-form render props in getRenderElementId", () => {
    expect(getRenderElementId(<h4 id="custom-heading">Heading</h4>)).toBe(
      "custom-heading",
    )
    expect(getRenderElementId(<h4 id="">Heading</h4>)).toBeUndefined()
    expect(getRenderElementId(<h4>Heading</h4>)).toBeUndefined()
    expect(
      getRenderElementId((props: object) => <h4 {...props} />),
    ).toBeUndefined()
    expect(getRenderElementId(undefined)).toBeUndefined()
    expect(getRenderElementId("not-an-element")).toBeUndefined()
  })

  it("resolves fallbackId precedence and composes caller refs cleanly in useSyncedRenderElementId during SSR", () => {
    const cleanupSpy = vi.fn()
    const callerRef = vi.fn(() => cleanupSpy)
    let capturedFromRender: SyncedRenderElementIdResult<HTMLHeadingElement> | null =
      null
    let capturedFromIdProp: SyncedRenderElementIdResult<HTMLHeadingElement> | null =
      null
    let capturedFromFallback: SyncedRenderElementIdResult<HTMLHeadingElement> | null =
      null

    const renderWithId = <h4 id="render-id">Heading</h4>
    const renderWithoutId = <h4>Heading</h4>

    function SyncedIdProbe() {
      capturedFromRender = useSyncedRenderElementId<HTMLHeadingElement>({
        render: renderWithId,
        id: "prop-id",
        fallbackId: "ctx-id",
        ref: callerRef,
      })
      capturedFromIdProp = useSyncedRenderElementId<HTMLHeadingElement>({
        render: renderWithoutId,
        id: "prop-id",
        fallbackId: "ctx-id",
      })
      capturedFromFallback = useSyncedRenderElementId<HTMLHeadingElement>({
        fallbackId: "ctx-id",
        ready: false,
      })
      return <h4 id={capturedFromRender.fallbackId}>title</h4>
    }

    const html = renderToString(<SyncedIdProbe />)
    expect(html).toContain('id="render-id"')
    expect(capturedFromRender!.fallbackId).toBe("render-id")
    expect(capturedFromRender!.syncedId).toBe("render-id")
    expect(capturedFromRender!.effectiveRender).toBe(renderWithId)
    expect(capturedFromIdProp!.fallbackId).toBe("prop-id")
    expect(capturedFromIdProp!.syncedId).toBe("prop-id")
    expect(capturedFromIdProp!.effectiveRender).toBe(renderWithoutId)
    expect(capturedFromFallback!.fallbackId).toBe("ctx-id")
    expect(capturedFromFallback!.syncedId).toBe("ctx-id")
    expect(capturedFromFallback!.effectiveRender).toBeUndefined()

    const detach = capturedFromRender!.ref(document.createElement("h4"))
    expect(callerRef).toHaveBeenCalledTimes(1)
    detach()
    expect(cleanupSpy).toHaveBeenCalledTimes(1)
  })

  it("tracks live post-mount DOM id attribute mutations, recovers on empty id, and disconnects on unmount", async () => {
    interface ObserverRecord {
      readonly target: Node
      readonly options: MutationObserverInit | undefined
      readonly trigger: () => void
      disconnected: boolean
    }
    const records: ObserverRecord[] = []

    class FakeMutationObserver {
      private readonly cb: MutationCallback
      private record: ObserverRecord | null = null

      constructor(cb: MutationCallback) {
        this.cb = cb
      }

      observe(target: Node, options?: MutationObserverInit) {
        this.record = {
          target,
          options,
          trigger: () => {
            if (this.record !== null && !this.record.disconnected) {
              this.cb([], this as unknown as MutationObserver)
            }
          },
          disconnected: false,
        }
        records.push(this.record)
      }

      disconnect() {
        if (this.record !== null) {
          this.record.disconnected = true
        }
      }

      takeRecords(): MutationRecord[] {
        return []
      }
    }

    const originalWindowObserver = window.MutationObserver
    vi.stubGlobal("MutationObserver", FakeMutationObserver)
    Object.defineProperty(window, "MutationObserver", {
      value: FakeMutationObserver,
      configurable: true,
      writable: true,
    })

    try {
      const renderFn: HeadingRenderFn = (props) => <h4 {...props}>title</h4>
      const snapshots: Array<
        SyncedRenderElementIdResult<HTMLHeadingElement, HeadingRenderFn>
      > = []

      function MutationProbe() {
        const result = useSyncedRenderElementId<
          HTMLHeadingElement,
          HeadingRenderFn
        >({
          id: "fallback-title",
          render: renderFn,
        })
        snapshots.push(result)
        return result.effectiveRender(
          { id: result.fallbackId, ref: result.ref },
          { active: true },
        )
      }

      const root = createTestRoot()
      await root.render(<MutationProbe />)

      const heading = root.container.querySelector("h4")!
      expect(records).toHaveLength(1)
      expect(records[0]!.target).toBe(heading)
      expect(records[0]!.options).toEqual({
        attributes: true,
        attributeFilter: ["id"],
      })
      expect(snapshots.at(-1)!.syncedId).toBe("fallback-title")

      heading.id = "state-updated-title"
      act(() => {
        records[0]!.trigger()
      })
      expect(snapshots.at(-1)!.syncedId).toBe("state-updated-title")

      heading.id = ""
      act(() => {
        records[0]!.trigger()
      })
      expect(snapshots.at(-1)!.syncedId).toBe("fallback-title")

      const snapshotsBeforeUnmount = snapshots.length
      root.unmount()
      expect(records[0]!.disconnected).toBe(true)

      heading.id = "after-disconnect"
      act(() => {
        records[0]!.trigger()
      })
      expect(snapshots).toHaveLength(snapshotsBeforeUnmount)
    } finally {
      Object.defineProperty(window, "MutationObserver", {
        value: originalWindowObserver,
        configurable: true,
        writable: true,
      })
    }
  })

  it("prefers the mounted element's ownerDocument.defaultView.MutationObserver in same-origin iframes and disconnects on unmount", async () => {
    interface ObserverRecord {
      readonly target: Node
      readonly options: MutationObserverInit | undefined
      readonly trigger: () => void
      disconnected: boolean
    }
    const parentRecords: ObserverRecord[] = []
    const iframeRecords: ObserverRecord[] = []

    function createObserverClass(sink: ObserverRecord[]) {
      return class RealmMutationObserver {
        private readonly cb: MutationCallback
        private record: ObserverRecord | null = null

        constructor(cb: MutationCallback) {
          this.cb = cb
        }

        observe(target: Node, options?: MutationObserverInit) {
          this.record = {
            target,
            options,
            trigger: () => {
              if (this.record !== null && !this.record.disconnected) {
                this.cb([], this as unknown as MutationObserver)
              }
            },
            disconnected: false,
          }
          sink.push(this.record)
        }

        disconnect() {
          if (this.record !== null) {
            this.record.disconnected = true
          }
        }

        takeRecords(): MutationRecord[] {
          return []
        }
      }
    }

    const ParentMutationObserver = createObserverClass(parentRecords)
    const IframeMutationObserver = createObserverClass(iframeRecords)
    const originalWindowObserver = window.MutationObserver

    vi.stubGlobal("MutationObserver", ParentMutationObserver)
    Object.defineProperty(window, "MutationObserver", {
      value: ParentMutationObserver,
      configurable: true,
      writable: true,
    })

    const iframe = document.createElement("iframe")
    document.body.appendChild(iframe)

    try {
      const iframeDoc = iframe.contentDocument!
      const iframeWin = iframe.contentWindow!
      Object.defineProperty(iframeWin, "MutationObserver", {
        value: IframeMutationObserver,
        configurable: true,
        writable: true,
      })

      const renderFn: HeadingRenderFn = (props) => (
        <h4 {...props} id="iframe-title-1">
          iframe heading
        </h4>
      )
      const snapshots: Array<
        SyncedRenderElementIdResult<HTMLHeadingElement, HeadingRenderFn>
      > = []

      function IframePortalProbe() {
        const result = useSyncedRenderElementId<
          HTMLHeadingElement,
          HeadingRenderFn
        >({
          id: "fallback-iframe",
          render: renderFn,
        })
        snapshots.push(result)
        return createPortal(
          result.effectiveRender(
            { id: result.fallbackId, ref: result.ref },
            { active: true },
          ),
          iframeDoc.body,
        )
      }

      const root = createTestRoot()
      await root.render(<IframePortalProbe />)

      const iframeHeading = iframeDoc.body.querySelector("h4")!
      expect(parentRecords).toHaveLength(0)
      expect(iframeRecords).toHaveLength(1)
      expect(iframeRecords[0]!.target).toBe(iframeHeading)
      expect(snapshots.at(-1)!.syncedId).toBe("iframe-title-1")

      iframeHeading.id = "iframe-title-2"
      act(() => {
        iframeRecords[0]!.trigger()
      })
      expect(snapshots.at(-1)!.syncedId).toBe("iframe-title-2")

      root.unmount()
      expect(iframeRecords[0]!.disconnected).toBe(true)
    } finally {
      iframe.remove()
      Object.defineProperty(window, "MutationObserver", {
        value: originalWindowObserver,
        configurable: true,
        writable: true,
      })
    }
  })
})
