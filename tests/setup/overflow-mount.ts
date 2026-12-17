import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { onTestFinished, vi } from "vitest"

import * as media from "@/lib/media-query-store"
import * as engine from "@/lib/responsive-engine"
import { checkOverflow } from "./overflow-budget"
import { overflowProbes } from "./overflow-reads"

// jsdom provides the real client mount and effects. Only deliver the dimensions
// that the browser projects obtain from layout, independently per notification.
export async function mountOverflow(list: string, initial: ReactElement) {
  const observers = new Map<Element, Observer>()
  class Observer implements ResizeObserver {
    constructor(readonly callback: ResizeObserverCallback) {}
    observe(node: Element) {
      observers.set(node, this)
    }
    unobserve(node: Element) {
      observers.delete(node)
    }
    disconnect() {
      for (const [target, callback] of observers)
        if (callback === this) observers.delete(target)
    }
  }
  const add = vi.fn()
  vi.stubGlobal("ResizeObserver", Observer)
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: false,
    addEventListener: add,
    removeEventListener: vi.fn(),
  }))
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })
  const subscribe = vi.spyOn(media, "subscribeMediaQuery")
  const parses = vi.spyOn(globalThis, "parseFloat")
  const compilations = [
    vi.spyOn(engine, "compileResponsiveTable"),
    vi.spyOn(engine, "compileBreakpointTierTable"),
    vi.spyOn(engine, "compileBreakpointCascade"),
  ]
  await act(async () => root.render(initial))
  const row = container.querySelector<HTMLElement>("ul,ol")!
  row.style.columnGap = "0px"
  const deliver = (
    target: Element,
    inlineSize: number,
  ): ResizeObserverEntry => ({
    target,
    contentBoxSize: [{ inlineSize, blockSize: 1 }],
    borderBoxSize: [{ inlineSize, blockSize: 1 }],
    devicePixelContentBoxSize: [],
    contentRect: new DOMRect(0, 0, inlineSize, 1),
  })
  function update(entries: ResizeObserverEntry[]) {
    const callback = observers.get(row)
    if (!callback) throw new Error("Missing list width observer")
    callback.callback(entries, callback)
  }
  function subscriptions() {
    return {
      subscriptions: subscribe.mock.calls.length,
      listeners: add.mock.calls.length,
    }
  }
  return {
    row,
    async add(next: ReactElement) {
      subscribe.mockClear()
      add.mockClear()
      await act(async () => root.render(next))
      const { gap, trigger, entries: boxes } = overflowProbes(row)
      const boundary = Array.from(
        row.querySelectorAll('[data-slot="breadcrumb-separator"]'),
      ).at(-1)
      await act(async () =>
        update([
          deliver(row, 1000),
          deliver(gap, 0),
          deliver(trigger, 30),
          ...boxes.map((box) => deliver(box, 60)),
          ...(boundary ? [deliver(boundary, 60)] : []),
        ]),
      )
      checkOverflow(list, "add entries", subscriptions())
    },
    async allocate(width: number) {
      parses.mockClear()
      for (const spy of compilations) spy.mockClear()
      subscribe.mockClear()
      add.mockClear()
      // Count Core spacing parses during delivery. jsdom itself uses
      // parseFloat to serialize React's subsequent inline style writes.
      let spacingParses = 0
      await act(async () => {
        update([deliver(row, width)])
        spacingParses = parses.mock.calls.length
      })
      checkOverflow(list, "allocate " + width, {
        ...subscriptions(),
        widthOnly: true,
        parses: spacingParses,
        compilations: compilations.reduce(
          (n, spy) => n + spy.mock.calls.length,
          0,
        ),
      })
    },
  }
}
