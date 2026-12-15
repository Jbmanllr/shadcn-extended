import { describe, expect, it, vi } from "vitest"

import {
  buildPreviewSyncMessage,
  buildPreviewUrl,
  computePreviewScale,
  DEFAULT_PREVIEW_OVERRIDES,
  formatPreviewTelemetry,
  handlePreviewHostMessageEvent,
  hasActivePopoverOverrides,
  isAllowedPreviewOrigin,
  parsePreviewHostMessage,
  parsePreviewQueryParams,
  parsePreviewSyncMessage,
  PREVIEW_BREAKPOINT_PRESETS,
  PREVIEW_MAX_WIDTH,
  PREVIEW_MIN_WIDTH,
  PREVIEW_READY_MESSAGE_TYPE,
  PREVIEW_STATE_MESSAGE_TYPE,
  PREVIEW_SYNC_MESSAGE_TYPE,
  readPreviewHostEvent,
  readPreviewSyncEvent,
  resetPreviewOverrides,
  resolveBreakpointFromWidth,
  snapPreviewWidth,
  stepPreviewWidth,
} from "../../src/lib/preview-protocol"

describe("preview protocol origin & schema validation", () => {
  it("labels unfamiliar surfaces including names inherited from Object", () => {
    expect(
      formatPreviewTelemetry({ breakpoint: "md", surface: "slide-panel" }),
    ).toContain("Slide Panel")
    expect(
      formatPreviewTelemetry({ breakpoint: "md", surface: "constructor" }),
    ).toContain("Constructor")
  })

  it("accepts strictly matching window.location.origin and rejects null or cross-origin senders", () => {
    const expected = "https://docs.shadcn-extended.dev"
    expect(isAllowedPreviewOrigin(expected, expected)).toBe(true)
    expect(isAllowedPreviewOrigin("https://evil.example", expected)).toBe(false)
    expect(
      isAllowedPreviewOrigin("http://docs.shadcn-extended.dev", expected),
    ).toBe(false)
    expect(isAllowedPreviewOrigin("null", expected)).toBe(false)
    expect(isAllowedPreviewOrigin("", expected)).toBe(false)
    expect(isAllowedPreviewOrigin(expected, "")).toBe(false)
  })

  it("validates PreviewSyncMessage payloads and rejects malformed fields", () => {
    expect(
      parsePreviewSyncMessage({
        type: "shadcn-extended:preview-sync",
        style: "lyra",
        theme: "dark",
        dir: "rtl",
        inputCapability: "coarse",
        resetNonce: 2,
      }),
    ).toEqual({
      type: "shadcn-extended:preview-sync",
      theme: "dark",
      dir: "rtl",
      inputCapability: "coarse",
      resetNonce: 2,
    })

    expect(parsePreviewSyncMessage(null)).toBeNull()
    expect(parsePreviewSyncMessage({ type: "other:event" })).toBeNull()
    expect(
      parsePreviewSyncMessage({
        type: "shadcn-extended:preview-sync",
        inputCapability: "invalid-input",
      }),
    ).toBeNull()
    expect(
      parsePreviewSyncMessage({
        type: "shadcn-extended:preview-sync",
        theme: "system",
      }),
    ).toBeNull()
    expect(
      parsePreviewSyncMessage({
        type: "shadcn-extended:preview-sync",
        dir: "ttb",
      }),
    ).toBeNull()
    expect(
      parsePreviewSyncMessage({
        type: "shadcn-extended:preview-sync",
        resetNonce: -1,
      }),
    ).toBeNull()
  })

  it("accepts anchor edges and rejects swipe tokens and prototype keys", () => {
    const message = {
      type: PREVIEW_STATE_MESSAGE_TYPE,
      width: 375,
      breakpoint: "base",
      inputCapability: "coarse",
      surface: "drawer",
    }
    for (const edge of ["top", "bottom", "left", "right"]) {
      expect(parsePreviewHostMessage({ ...message, edge })).toEqual({
        ...message,
        edge,
      })
    }
    for (const edge of ["up", "down", "constructor", "__proto__", null]) {
      expect(parsePreviewHostMessage({ ...message, edge })).toBeNull()
    }
  })

  it("validates PreviewHostMessage payloads and filters events by origin", () => {
    const origin = "https://docs.shadcn-extended.dev"

    expect(
      parsePreviewHostMessage({ type: "shadcn-extended:preview-ready" }),
    ).toEqual({
      type: "shadcn-extended:preview-ready",
    })

    expect(
      parsePreviewHostMessage({
        type: "shadcn-extended:preview-state",
        width: 375,
        breakpoint: "base",
        inputCapability: "coarse",
        surface: "drawer",
        edge: "bottom",
      }),
    ).toEqual({
      type: "shadcn-extended:preview-state",
      width: 375,
      breakpoint: "base",
      inputCapability: "coarse",
      surface: "drawer",
      edge: "bottom",
    })

    expect(
      parsePreviewHostMessage({
        type: "shadcn-extended:preview-state",
        width: -10,
        breakpoint: "base",
        inputCapability: "fine",
      }),
    ).toBeNull()

    expect(
      readPreviewSyncEvent(
        {
          origin: "https://attacker.example",
          data: { type: "shadcn-extended:preview-sync", theme: "light" },
        },
        origin,
      ),
    ).toBeNull()

    expect(
      readPreviewHostEvent(
        {
          origin,
          data: {
            type: "shadcn-extended:preview-state",
            width: 768,
            breakpoint: "md",
            inputCapability: "fine",
            surface: "sheet",
            edge: "right",
          },
        },
        origin,
      ),
    ).toEqual({
      type: "shadcn-extended:preview-state",
      width: 768,
      breakpoint: "md",
      inputCapability: "fine",
      surface: "sheet",
      edge: "right",
    })
  })
})

describe("preview URL query serialization & parsing", () => {
  it("serializes frozen /preview/<demo> URLs and parses query overrides cleanly", () => {
    const url = buildPreviewUrl("adaptive-dialog-demo", {
      theme: "dark",
      dir: "rtl",
      input: "coarse",
    })
    expect(url).toBe(
      "/preview/adaptive-dialog-demo?theme=dark&dir=rtl&input=coarse",
    )

    expect(
      parsePreviewQueryParams(
        "?style=base-lyra&theme=DARK&dir=RTL&input=COARSE",
      ),
    ).toEqual({
      theme: "dark",
      dir: "rtl",
      input: "coarse",
    })

    expect(parsePreviewQueryParams("?theme=system&dir=up&input=pen")).toEqual(
      {},
    )
  })
})

describe("breakpoint resolution, snap detents & proportional scaling math", () => {
  it("resolves Tailwind v4 breakpoints from viewport width", () => {
    for (const width of [NaN, Infinity, -Infinity, -1]) {
      expect(resolveBreakpointFromWidth(width)).toBe("base")
    }
    expect(resolveBreakpointFromWidth(1023.9)).toBe("md")
    expect(resolveBreakpointFromWidth(1279.9)).toBe("lg")
    expect(resolveBreakpointFromWidth(1535.9)).toBe("xl")
    expect(resolveBreakpointFromWidth(320)).toBe("base")
    expect(resolveBreakpointFromWidth(639)).toBe("base")
    expect(resolveBreakpointFromWidth(640)).toBe("sm")
    expect(resolveBreakpointFromWidth(767)).toBe("sm")
    expect(resolveBreakpointFromWidth(768)).toBe("md")
    expect(resolveBreakpointFromWidth(1024)).toBe("lg")
    expect(resolveBreakpointFromWidth(1280)).toBe("xl")
    expect(resolveBreakpointFromWidth(1536)).toBe("2xl")
  })

  it("offers presets through lg and snap detents through xl even at Studio widths", () => {
    expect(
      PREVIEW_BREAKPOINT_PRESETS.map(({ id, width }) => [id, width]),
    ).toEqual([
      ["auto", null],
      ["base", 375],
      ["sm", 640],
      ["md", 768],
      ["lg", 1024],
    ])
    expect(snapPreviewWidth(1534, { maxWidth: 1600 })).toBe(1534)
  })

  it("clamps width to 320-1440px, snaps to detents within threshold, and steps keyboard deltas", () => {
    expect(snapPreviewWidth(200)).toBe(PREVIEW_MIN_WIDTH)
    expect(snapPreviewWidth(1800)).toBe(PREVIEW_MAX_WIDTH)
    expect(snapPreviewWidth(370)).toBe(375)
    expect(snapPreviewWidth(646)).toBe(640)
    expect(snapPreviewWidth(762)).toBe(768)
    expect(snapPreviewWidth(1030)).toBe(1024)
    expect(snapPreviewWidth(1272)).toBe(1280)
    expect(snapPreviewWidth(500)).toBe(500)

    expect(stepPreviewWidth(640, 1, false)).toBe(656)
    expect(stepPreviewWidth(640, -1, true)).toBe(576)
    expect(stepPreviewWidth(330, -1, true)).toBe(PREVIEW_MIN_WIDTH)
    expect(stepPreviewWidth(1420, 1, true)).toBe(PREVIEW_MAX_WIDTH)
  })

  it("computes narrow-column proportional scaling and zoom percentage without overflow", () => {
    const unscaled = computePreviewScale({
      requestedWidth: 640,
      availableWidth: 800,
      requestedHeight: 480,
    })
    expect(unscaled).toEqual({
      requestedWidth: 640,
      availableWidth: 800,
      scale: 1,
      scaledWidth: 640,
      scaledHeight: 480,
      zoomPercent: 100,
      isScaled: false,
    })

    const scaled = computePreviewScale({
      requestedWidth: 1024,
      availableWidth: 375,
      requestedHeight: 480,
    })
    expect(scaled.isScaled).toBe(true)
    expect(scaled.scale).toBeCloseTo(375 / 1024, 6)
    expect(scaled.scaledWidth).toBe(375)
    expect(scaled.scaledHeight).toBe(Math.round(480 * (375 / 1024)))
    expect(scaled.zoomPercent).toBe(37)

    const autoMode = computePreviewScale({
      requestedWidth: null,
      availableWidth: 375,
      requestedHeight: 480,
    })
    expect(autoMode.isScaled).toBe(false)
    expect(autoMode.scale).toBe(1)
    expect(autoMode.scaledHeight).toBe(480)
  })
})

describe("telemetry formatting", () => {
  it("formats Breakpoint, Surface, and Edge Direction into concise badges", () => {
    expect(
      formatPreviewTelemetry({
        breakpoint: "base",
        surface: "drawer",
        edge: "bottom",
      }),
    ).toBe("base · Drawer (bottom)")

    expect(
      formatPreviewTelemetry({
        breakpoint: "sm",
        surface: "sheet",
        edge: "right",
      }),
    ).toBe("sm · Sheet (right)")

    expect(
      formatPreviewTelemetry({
        breakpoint: "lg",
        surface: "dialog",
      }),
    ).toBe("lg · Dialog")

    expect(
      formatPreviewTelemetry({
        breakpoint: "md",
        surface: "hover-card",
      }),
    ).toBe("md · Hover Card")

    expect(
      formatPreviewTelemetry({
        breakpoint: "md",
      }),
    ).toBe("md")
  })
})

describe("Reset preview state isolation and override indicators", () => {
  it("resets local overrides and increments resetNonce without mutating global preferences", () => {
    const globalTheme = "dark" as const
    const modified = {
      theme: "light",
      dir: "rtl",
      inputCapability: "coarse",
      resetNonce: 1,
    } as const

    expect(buildPreviewSyncMessage(modified, globalTheme)).toEqual({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      theme: "light",
      dir: "rtl",
      inputCapability: "coarse",
      resetNonce: 1,
    })

    expect(hasActivePopoverOverrides(modified, "override")).toBe(true)
    expect(
      hasActivePopoverOverrides(
        { ...DEFAULT_PREVIEW_OVERRIDES, inputCapability: "coarse" },
        "primary",
      ),
    ).toBe(false)
    expect(
      hasActivePopoverOverrides(
        { ...DEFAULT_PREVIEW_OVERRIDES, inputCapability: "coarse" },
        "override",
      ),
    ).toBe(true)

    const reset = resetPreviewOverrides(modified)
    expect(reset).toEqual({
      theme: null,
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 2,
    })
    expect(hasActivePopoverOverrides(reset, "override")).toBe(false)
    expect(buildPreviewSyncMessage(reset, globalTheme)).toEqual({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      theme: "dark",
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 2,
    })
    expect(modified.resetNonce).toBe(1)
  })
})

describe("iframe postMessage handshake & pending override sync", () => {
  it("syncs pending local overrides on PREVIEW_READY_MESSAGE_TYPE even when already ready, and rejects untrusted senders", () => {
    const origin = "https://docs.shadcn-extended.dev"
    const iframeWindow = { name: "preview-frame" }
    const otherWindow = { name: "other-frame" }

    let pendingSync = buildPreviewSyncMessage(
      {
        theme: "dark",
        dir: "rtl",
        inputCapability: "coarse",
        resetNonce: 1,
      },
      "light",
    )

    let ready = false
    const onReady = vi.fn(() => {
      ready = true
    })
    const onState = vi.fn()
    const postSync = vi.fn()

    // Untrusted origin or source is ignored
    expect(
      handlePreviewHostMessageEvent(
        {
          origin: "https://evil.example",
          source: iframeWindow,
          data: { type: PREVIEW_READY_MESSAGE_TYPE },
        },
        {
          iframeWindow,
          expectedOrigin: origin,
          getLatestSyncMessage: () => pendingSync,
          onReady,
          onState,
          postSync,
        },
      ),
    ).toBeNull()
    expect(
      handlePreviewHostMessageEvent(
        {
          origin,
          source: otherWindow,
          data: { type: PREVIEW_READY_MESSAGE_TYPE },
        },
        {
          iframeWindow,
          expectedOrigin: origin,
          getLatestSyncMessage: () => pendingSync,
          onReady,
          onState,
          postSync,
        },
      ),
    ).toBeNull()
    expect(ready).toBe(false)
    expect(postSync).not.toHaveBeenCalled()

    // First PREVIEW_READY_MESSAGE_TYPE marks ready and syncs pending overrides
    const readyResult = handlePreviewHostMessageEvent(
      {
        origin,
        source: iframeWindow,
        data: { type: PREVIEW_READY_MESSAGE_TYPE },
      },
      {
        iframeWindow,
        expectedOrigin: origin,
        getLatestSyncMessage: () => pendingSync,
        onReady,
        onState,
        postSync,
      },
    )
    expect(readyResult).toEqual({ type: PREVIEW_READY_MESSAGE_TYPE })
    expect(ready).toBe(true)
    expect(postSync).toHaveBeenCalledTimes(1)
    expect(postSync).toHaveBeenLastCalledWith({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      theme: "dark",
      dir: "rtl",
      inputCapability: "coarse",
      resetNonce: 1,
    })

    // PREVIEW_STATE_MESSAGE_TYPE updates telemetry without losing ready state
    handlePreviewHostMessageEvent(
      {
        origin,
        source: iframeWindow,
        data: {
          type: PREVIEW_STATE_MESSAGE_TYPE,
          width: 375,
          breakpoint: "base",
          inputCapability: "coarse",
          surface: "drawer",
          edge: "bottom",
        },
      },
      {
        iframeWindow,
        expectedOrigin: origin,
        getLatestSyncMessage: () => pendingSync,
        onReady,
        onState,
        postSync,
      },
    )
    expect(onState).toHaveBeenCalledWith({
      type: PREVIEW_STATE_MESSAGE_TYPE,
      width: 375,
      breakpoint: "base",
      inputCapability: "coarse",
      surface: "drawer",
      edge: "bottom",
    })

    // Subsequent PREVIEW_READY_MESSAGE_TYPE (e.g. after startTransition hydration/reload)
    // still posts the latest pending overrides even though ready is already true.
    pendingSync = buildPreviewSyncMessage(
      {
        theme: null,
        dir: "ltr",
        inputCapability: "fine",
        resetNonce: 2,
      },
      "light",
    )
    handlePreviewHostMessageEvent(
      {
        origin,
        source: iframeWindow,
        data: { type: PREVIEW_READY_MESSAGE_TYPE },
      },
      {
        iframeWindow,
        expectedOrigin: origin,
        getLatestSyncMessage: () => pendingSync,
        onReady,
        onState,
        postSync,
      },
    )
    expect(postSync).toHaveBeenCalledTimes(2)
    expect(postSync).toHaveBeenLastCalledWith({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      theme: "light",
      dir: "ltr",
      inputCapability: "fine",
      resetNonce: 2,
    })
  })
})

it("uses reports from the current Studio recipe and width, including a deferred swap", () => {
  const origin = "https://docs.shadcn-extended.dev"
  const source = {}
  const onState = vi.fn()
  const send = (sessionNonce: number, width: number) => {
    const data = {
      type: PREVIEW_STATE_MESSAGE_TYPE,
      width,
      breakpoint: "md",
      inputCapability: "fine",
      surface: "drawer",
      edge: "bottom",
      sessionNonce,
      deferred: "composition",
    }
    return handlePreviewHostMessageEvent(
      { origin, source, data },
      {
        expectedOrigin: origin,
        iframeWindow: source,
        expectedSession: 4,
        expectedWidth: 800,
        getLatestSyncMessage: () => ({ type: PREVIEW_SYNC_MESSAGE_TYPE }),
        onState,
        onReady: vi.fn(),
        postSync: vi.fn(),
      },
    )
  }
  expect(send(3, 800)).toBeNull()
  expect(send(4, 768)).toBeNull()
  expect(onState).not.toHaveBeenCalled()
  expect(send(4, 800)).toMatchObject({
    width: 800,
    surface: "drawer",
    deferred: "composition",
    sessionNonce: 4,
  })
  expect(onState).toHaveBeenCalledOnce()
})
