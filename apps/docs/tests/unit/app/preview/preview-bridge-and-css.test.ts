import { describe, expect, it, vi } from "vitest"

import {
  createPreviewFrameBridge,
  createPreviewHostBridge,
  createWindowFrameEndpoint,
  type PreviewRuntimeState,
} from "../../../../src/lib/preview/bridge"
import { measureUsableStageWidth } from "../../../../src/lib/preview/viewport"
import { createMemoryPreviewChannel } from "../../infra/memory-preview-channel"

const INITIAL_CLIENT_STATE: PreviewRuntimeState = {
  theme: "light",
  dir: "ltr",
  inputOverride: "auto",
  remountKey: 0,
  syncSeq: 0,
}

describe("astra:F4 — preview postMessage handshake recovery & event.source validation", () => {
  it("recovers an eager iframe that booted before host hydration via ping, delivers customPayload, and rejects rogue sources", () => {
    const channel = createMemoryPreviewChannel()
    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_CLIENT_STATE,
    })
    frame.setTelemetryReader(() => ({
      width: 640,
      breakpoint: "sm",
      inputCapability: "fine",
      surface: "sheet",
      edge: "right",
    }))

    // Frame boots and sends preview-ready + preview-state BEFORE host attaches
    const stopFrame = frame.start()
    expect(channel.frameOutbound).toHaveLength(2)

    const onTelemetryChange = vi.fn()
    const host = createPreviewHostBridge(channel.hostEndpoint, {
      sync: {
        theme: "dark",
        dir: "rtl",
        inputCapability: "auto",
        resetNonce: 0,
      },
      customPayload: { recovered: true },
      onTelemetryChange,
    })
    const stopHost = host.start()

    try {
      // Host-initiated ping recovered the eager frame without a second preview-ready
      expect(channel.hostOutbound[0]).toEqual({
        type: "shadcn-extended:preview-sync",
        theme: "dark",
        dir: "rtl",
        inputCapability: "auto",
        resetNonce: 0,
        ping: true,
      })
      expect(frame.getSnapshot()).toMatchObject({
        theme: "dark",
        dir: "rtl",
        inputOverride: "auto",
        syncSeq: 1,
      })
      expect(frame.getCustomPayload()).toEqual({ recovered: true })
      expect(host.getSnapshot().ready).toBe(true)
      expect(host.getSnapshot().telemetry).toEqual({
        type: "shadcn-extended:preview-state",
        width: 640,
        breakpoint: "sm",
        inputCapability: "fine",
        surface: "sheet",
        edge: "right",
      })
      expect(onTelemetryChange).toHaveBeenCalledTimes(1)

      // Same-origin sibling (wrong source) cannot mutate frame state, while parent source can
      const rogueWindow = { name: "rogue" }
      channel.deliverToFrame({
        source: rogueWindow,
        data: {
          type: "shadcn-extended:preview-sync",
          dir: "ltr",
          ping: true,
        },
      })
      expect(frame.getSnapshot().dir).toBe("rtl")
      expect(frame.getSnapshot().syncSeq).toBe(1)

      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-sync",
          inputCapability: "coarse",
        },
      })
      expect(frame.getSnapshot().inputOverride).toBe("coarse")
      expect(frame.getSnapshot().dir).toBe("rtl")
      expect(frame.getSnapshot().syncSeq).toBe(2)
    } finally {
      stopHost()
      stopFrame()
    }
  })

  it("supports top-level /preview/* window endpoints without self-posting loops while accepting direct custom payloads", () => {
    const listeners = new Set<(event: MessageEvent) => void>()
    const postMessage = vi.fn()
    const topWindow = {
      location: { origin: "https://docs.shadcn-extended.dev" } as Location,
      postMessage,
      addEventListener: (
        _type: string,
        fn: EventListenerOrEventListenerObject,
      ) => {
        if (typeof fn === "function") {
          listeners.add(fn as (event: MessageEvent) => void)
        }
      },
      removeEventListener: (
        _type: string,
        fn: EventListenerOrEventListenerObject,
      ) => {
        if (typeof fn === "function") {
          listeners.delete(fn as (event: MessageEvent) => void)
        }
      },
      parent: null as unknown as Window,
    }
    topWindow.parent = topWindow as unknown as Window

    const frame = createPreviewFrameBridge(
      createWindowFrameEndpoint(topWindow),
      {
        resolveInitialState: () => INITIAL_CLIENT_STATE,
      },
    )
    const stop = frame.start()
    try {
      // Top-level preview route does not post preview-ready back to itself
      expect(postMessage).not.toHaveBeenCalled()

      // Direct window.postMessage({ type: "shadcn-extended:preview-custom-payload", payload })
      // used by Playwright studio-surfaces.ts is accepted when source === window.parent
      for (const listener of listeners) {
        listener({
          origin: "https://docs.shadcn-extended.dev",
          source: topWindow,
          data: {
            type: "shadcn-extended:preview-custom-payload",
            payload: { sessionNonce: 7 },
          },
        } as unknown as MessageEvent)
      }
      expect(frame.getCustomPayload()).toEqual({ sessionNonce: 7 })
    } finally {
      stop()
    }
  })
})

describe("astra:F6 — preview hydration skips writing SSR_PREVIEW_STATE before client snapshot syncs", () => {
  it("guards DOM sync effect against initial SSR_PREVIEW_STATE hydration flush and applies client runtime once synced", () => {
    vi.stubGlobal("window", {
      location: {
        pathname: "/preview/adaptive-dialog-demo",
        search: "?dir=rtl&theme=dark&input=coarse",
      },
      localStorage: {
        getItem: () => null,
      },
      matchMedia: () => ({ matches: false }),
    })

    try {
      const channel = createMemoryPreviewChannel()
      const frame = createPreviewFrameBridge(channel.frameEndpoint)

      const classes = new Set<string>(["dark"])
      const attributes = new Map<string, string>([["dir", "rtl"]])
      const style = { colorScheme: "dark" }
      const fakeDoc = {
        documentElement: {
          setAttribute: (name: string, value: string) =>
            attributes.set(name, value),
          removeAttribute: (name: string) => attributes.delete(name),
          classList: {
            remove: (...names: string[]) => {
              for (const n of names) classes.delete(n)
            },
            add: (...names: string[]) => {
              for (const n of names) classes.add(n)
            },
          },
          style,
        },
      } as unknown as Document

      // During hydrateRoot passive effect flush, runtime is the server snapshot while live snapshot is client state
      const ssrSnapshot = frame.getServerSnapshot()
      expect(frame.shouldSyncDocument(ssrSnapshot)).toBe(false)
      expect(frame.syncDocument(fakeDoc, ssrSnapshot)).toBe(false)
      expect(attributes.get("dir")).toBe("rtl")
      expect(classes.has("dark")).toBe(true)

      const clientRuntime = frame.getSnapshot()
      expect(clientRuntime.dir).toBe("rtl")
      expect(clientRuntime.theme).toBe("dark")
      expect(clientRuntime.inputOverride).toBe("coarse")
      expect(frame.shouldSyncDocument(clientRuntime)).toBe(true)
      expect(frame.syncDocument(fakeDoc, clientRuntime)).toBe(true)
      expect(attributes.get("data-simulated-input")).toBe("coarse")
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
