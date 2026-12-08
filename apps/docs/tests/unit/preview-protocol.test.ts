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
  PREVIEW_MAX_WIDTH,
  PREVIEW_MIN_WIDTH,
  PREVIEW_READY_MESSAGE_TYPE,
  PREVIEW_STATE_MESSAGE_TYPE,
  PREVIEW_SYNC_MESSAGE_TYPE,
  readPreviewHostEvent,
  readPreviewSyncEvent,
  resetPreviewOverrides,
  resolveBreakpointFromWidth,
  resolveEffectivePreviewState,
  snapPreviewWidth,
  stepPreviewWidth,
} from "../../src/lib/preview-protocol"

describe("preview protocol origin & schema validation", () => {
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
      style: "lyra",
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
        style: "invalid-style",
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
          data: { type: "shadcn-extended:preview-sync", style: "nova" },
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
    const url = buildPreviewUrl("responsive-dialog-demo", {
      style: "maia",
      theme: "dark",
      dir: "rtl",
      input: "coarse",
    })
    expect(url).toBe(
      "/preview/responsive-dialog-demo?style=maia&theme=dark&dir=rtl&input=coarse",
    )

    expect(
      parsePreviewQueryParams(
        "?style=base-lyra&theme=DARK&dir=RTL&input=COARSE",
      ),
    ).toEqual({
      style: "lyra",
      theme: "dark",
      dir: "rtl",
      input: "coarse",
    })

    expect(
      parsePreviewQueryParams("?style=bad&theme=system&dir=up&input=pen"),
    ).toEqual({})
  })
})

describe("breakpoint resolution, snap detents & proportional scaling math", () => {
  it("resolves Tailwind v4 breakpoints from viewport width", () => {
    expect(resolveBreakpointFromWidth(320)).toBe("base")
    expect(resolveBreakpointFromWidth(639)).toBe("base")
    expect(resolveBreakpointFromWidth(640)).toBe("sm")
    expect(resolveBreakpointFromWidth(767)).toBe("sm")
    expect(resolveBreakpointFromWidth(768)).toBe("md")
    expect(resolveBreakpointFromWidth(1024)).toBe("lg")
    expect(resolveBreakpointFromWidth(1280)).toBe("xl")
    expect(resolveBreakpointFromWidth(1536)).toBe("2xl")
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
    const globalPrefs = { style: "vega", theme: "dark" } as const
    const modified = {
      style: "lyra",
      theme: "light",
      dir: "rtl",
      inputCapability: "coarse",
      resetNonce: 1,
    } as const

    expect(resolveEffectivePreviewState(modified, globalPrefs)).toEqual({
      style: "lyra",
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
      style: null,
      theme: null,
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 2,
    })
    expect(hasActivePopoverOverrides(reset, "override")).toBe(false)
    expect(resolveEffectivePreviewState(reset, globalPrefs)).toEqual({
      style: "vega",
      theme: "dark",
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 2,
    })
    expect(globalPrefs).toEqual({ style: "vega", theme: "dark" })
  })
})

describe("iframe postMessage handshake & pending override sync", () => {
  it("syncs pending local overrides on PREVIEW_READY_MESSAGE_TYPE even when already ready, and rejects untrusted senders", () => {
    const origin = "https://docs.shadcn-extended.dev"
    const iframeWindow = { name: "preview-frame" }
    const otherWindow = { name: "other-frame" }

    let pendingSync = buildPreviewSyncMessage(
      {
        style: "lyra",
        theme: "dark",
        dir: "rtl",
        inputCapability: "coarse",
        resetNonce: 1,
      },
      { style: "nova", theme: "light" },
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
      style: "lyra",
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
        style: "maia",
        theme: null,
        dir: "ltr",
        inputCapability: "fine",
        resetNonce: 2,
      },
      { style: "nova", theme: "light" },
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
      style: "maia",
      theme: "light",
      dir: "ltr",
      inputCapability: "fine",
      resetNonce: 2,
    })
  })
})
