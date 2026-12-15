import { describe, expect, it, vi } from "vitest"

import {
  measureUsableStageWidth,
  parsePreviewSyncMessage,
  PREVIEW_SYNC_MESSAGE_TYPE,
  readPreviewSyncEvent,
} from "../../../src/lib/preview-protocol"
import {
  createPreviewStore,
  shouldApplyPreviewDocumentSync,
  SSR_PREVIEW_STATE,
} from "../../../src/routes/preview.$demo"

describe("astra:F4 — preview postMessage handshake recovery & event.source validation", () => {
  it("supports ping on PreviewSyncMessage and enforces expectedSource === window.parent in readPreviewSyncEvent", () => {
    const origin = "https://docs.shadcn-extended.dev"
    const parentWindow = { name: "parent" }
    const rogueWindow = { name: "rogue" }

    expect(
      parsePreviewSyncMessage({
        type: PREVIEW_SYNC_MESSAGE_TYPE,
        theme: "dark",
        ping: true,
      }),
    ).toEqual({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      theme: "dark",
      ping: true,
    })

    expect(
      parsePreviewSyncMessage({
        type: PREVIEW_SYNC_MESSAGE_TYPE,
        ping: "yes",
      }),
    ).toBeNull()

    expect(
      readPreviewSyncEvent(
        {
          origin,
          source: rogueWindow,
          data: { type: PREVIEW_SYNC_MESSAGE_TYPE, dir: "rtl", ping: true },
        },
        origin,
        parentWindow,
      ),
    ).toBeNull()

    expect(
      readPreviewSyncEvent(
        {
          origin,
          source: parentWindow,
          data: { type: PREVIEW_SYNC_MESSAGE_TYPE, dir: "rtl", ping: true },
        },
        origin,
        parentWindow,
      ),
    ).toEqual({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      dir: "rtl",
      ping: true,
    })
  })
})

describe("astra:F6 — preview hydration skips writing SSR_PREVIEW_STATE before client snapshot syncs", () => {
  it("guards DOM sync effect against initial SSR_PREVIEW_STATE hydration flush", () => {
    vi.stubGlobal("window", {
      location: {
        pathname: "/preview/adaptive-dialog-demo",
        search: "?dir=rtl&theme=dark",
      },
      localStorage: {
        getItem: () => null,
      },
      matchMedia: () => ({ matches: false }),
    })

    try {
      const store = createPreviewStore()
      // During hydrateRoot passive effect flush, runtime is SSR_PREVIEW_STATE while live snapshot is client state
      expect(shouldApplyPreviewDocumentSync(SSR_PREVIEW_STATE, store)).toBe(
        false,
      )

      const clientRuntime = store.getSnapshot()
      expect(clientRuntime.dir).toBe("rtl")
      expect(clientRuntime.theme).toBe("dark")
      expect(shouldApplyPreviewDocumentSync(clientRuntime, store)).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe("astra:F16 — ComponentPreview measures usable content-box width excluding horizontal padding", () => {
  it("subtracts horizontal padding from clientWidth and prefers ResizeObserver contentBoxSize", () => {
    vi.stubGlobal("getComputedStyle", () => ({
      paddingLeft: "8px",
      paddingRight: "8px",
    }))

    try {
      const stageEl = { clientWidth: 360 } as unknown as HTMLElement
      expect(measureUsableStageWidth(stageEl)).toBe(344)

      // ResizeObserver contentBoxSize is already padding-excluded
      const entryWithContentBox = {
        contentBoxSize: [{ inlineSize: 336.4, blockSize: 480 }],
        contentRect: { width: 336.4, height: 480 },
      } as unknown as ResizeObserverEntry
      expect(measureUsableStageWidth(stageEl, entryWithContentBox)).toBe(336)

      const entryWithContentRect = {
        contentRect: { width: 344, height: 480 },
      } as unknown as ResizeObserverEntry
      expect(measureUsableStageWidth(stageEl, entryWithContentRect)).toBe(344)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
