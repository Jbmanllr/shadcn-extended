import { describe, expect, it, vi } from "vitest"

import {
  buildPreviewUrl,
  createPreviewFrameBridge,
  createPreviewHostBridge,
  DEFAULT_PREVIEW_OVERRIDES,
  hasActivePopoverOverrides,
  parsePreviewQueryParams,
  resetPreviewOverrides,
  resolvePreviewSyncState,
  type PreviewRuntimeState,
  type PreviewSyncState,
  type PreviewViewportObservation,
} from "../../src/lib/preview/bridge"
import { createMemoryPreviewChannel } from "./infra/memory-preview-channel"
import {
  applyPreviewDragDelta,
  applyPreviewOverrideReset,
  applyPreviewResizeKey,
  beginPreviewDragSession,
  computePreviewScale,
  formatPreviewTelemetry,
  formatPreviewTelemetryReadout,
  INITIAL_PREVIEW_VIEWPORT,
  PREVIEW_BREAKPOINT_PRESETS,
  PREVIEW_MAX_WIDTH,
  PREVIEW_MIN_WIDTH,
  resolveBreakpointFromWidth,
  resolvePreviewStageProfile,
  resolvePreviewViewportMetrics,
  selectPreviewPreset,
  setExactPreviewWidth,
  snapPreviewWidth,
  stepPreviewWidth,
  STUDIO_MAX_WIDTH,
} from "../../src/lib/preview/viewport"

const DEFAULT_SYNC: PreviewSyncState = {
  theme: "light",
  dir: "ltr",
  inputCapability: "auto",
  resetNonce: 0,
}

const INITIAL_FRAME_STATE: PreviewRuntimeState = {
  theme: "light",
  dir: "ltr",
  inputOverride: "auto",
  remountKey: 0,
  syncSeq: 0,
}

describe("paired preview bridge origin, source & wire schema validation", () => {
  it("labels unfamiliar surfaces including names inherited from Object", () => {
    expect(
      formatPreviewTelemetry({ breakpoint: "md", surface: "slide-panel" }),
    ).toContain("Slide Panel")
    expect(
      formatPreviewTelemetry({ breakpoint: "md", surface: "constructor" }),
    ).toContain("Constructor")
  })

  it("rejects cross-origin, null, empty, scheme-mismatched, and rogue-source envelopes on both host and frame", () => {
    const channel = createMemoryPreviewChannel({
      hostOrigin: "https://docs.shadcn-extended.dev",
    })
    const onTelemetryChange = vi.fn()
    const host = createPreviewHostBridge(channel.hostEndpoint, {
      sync: DEFAULT_SYNC,
      onTelemetryChange,
    })
    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_FRAME_STATE,
    })

    const stopHost = host.start()
    const stopFrame = frame.start()
    const baselineSyncSeq = frame.getSnapshot().syncSeq
    const baselineHostPosts = channel.hostOutbound.length

    try {
      const rogueSource = { role: "rogue" }
      const badOrigins = [
        "https://evil.example",
        "http://docs.shadcn-extended.dev",
        "null",
        "",
      ]

      for (const badOrigin of badOrigins) {
        channel.deliverToFrame({
          origin: badOrigin,
          data: { type: "shadcn-extended:preview-sync", theme: "dark" },
        })
        channel.deliverToFrame({
          origin: badOrigin,
          data: {
            type: "shadcn-extended:preview-custom-payload",
            payload: { badOrigin },
          },
        })
        channel.deliverToHost({
          origin: badOrigin,
          data: {
            type: "shadcn-extended:preview-state",
            width: 375,
            breakpoint: "base",
            inputCapability: "coarse",
            surface: "drawer",
          },
        })
      }

      channel.deliverToFrame({
        source: rogueSource,
        data: { type: "shadcn-extended:preview-sync", dir: "rtl" },
      })
      channel.deliverToFrame({
        source: rogueSource,
        data: {
          type: "shadcn-extended:preview-custom-payload",
          payload: { rogue: true },
        },
      })
      channel.deliverToHost({
        source: rogueSource,
        data: { type: "shadcn-extended:preview-ready" },
      })
      channel.deliverToHost({
        source: rogueSource,
        data: {
          type: "shadcn-extended:preview-state",
          width: 375,
          breakpoint: "base",
          inputCapability: "coarse",
          surface: "drawer",
        },
      })

      expect(frame.getSnapshot().syncSeq).toBe(baselineSyncSeq)
      expect(frame.getSnapshot().theme).toBe("light")
      expect(frame.getSnapshot().dir).toBe("ltr")
      expect(frame.getCustomPayload()).toBeUndefined()
      expect(onTelemetryChange).not.toHaveBeenCalled()
      expect(host.getSnapshot().telemetry).toBeNull()
      expect(channel.hostOutbound.length).toBe(baselineHostPosts)

      // Empty expected origin also rejects matching empty origin
      const emptyOriginChannel = createMemoryPreviewChannel({
        hostOrigin: "",
        frameOrigin: "",
      })
      const emptyHost = createPreviewHostBridge(
        emptyOriginChannel.hostEndpoint,
        { sync: DEFAULT_SYNC },
      )
      const stopEmpty = emptyHost.start()
      try {
        emptyOriginChannel.deliverToHost({
          origin: "",
          data: { type: "shadcn-extended:preview-ready" },
        })
        expect(emptyHost.getSnapshot().ready).toBe(false)
      } finally {
        stopEmpty()
      }

      // Detached frame endpoint (peer() === null) rejects envelopes with source: null
      const nullPeerListeners = new Set<
        (envelope: { origin: string; source: unknown; data: unknown }) => void
      >()
      const nullPeerFrame = createPreviewFrameBridge(
        {
          origin: "https://docs.shadcn-extended.dev",
          peer: () => null,
          postMessage() {},
          subscribe(listener) {
            nullPeerListeners.add(listener)
            return () => {
              nullPeerListeners.delete(listener)
            }
          },
        },
        { resolveInitialState: () => INITIAL_FRAME_STATE },
      )
      const stopNullPeer = nullPeerFrame.start()
      try {
        expect(nullPeerListeners.size).toBe(1)
        for (const listener of nullPeerListeners) {
          listener({
            origin: "https://docs.shadcn-extended.dev",
            source: null,
            data: { type: "shadcn-extended:preview-sync", theme: "dark" },
          })
          listener({
            origin: "https://docs.shadcn-extended.dev",
            source: null,
            data: {
              type: "shadcn-extended:preview-custom-payload",
              payload: { forged: true },
            },
          })
        }
        expect(nullPeerFrame.getSnapshot().syncSeq).toBe(0)
        expect(nullPeerFrame.getSnapshot().theme).toBe("light")
        expect(nullPeerFrame.getCustomPayload()).toBeUndefined()
      } finally {
        stopNullPeer()
      }
    } finally {
      stopFrame()
      stopHost()
    }
  })

  it("validates preview-sync wire payloads and rejects malformed fields on the frame bridge", () => {
    const channel = createMemoryPreviewChannel()
    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_FRAME_STATE,
    })
    const stopFrame = frame.start()

    try {
      // Valid sync message ignores unknown fields (e.g. legacy style)
      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-sync",
          style: "lyra",
          theme: "dark",
          dir: "rtl",
          inputCapability: "coarse",
          resetNonce: 2,
        },
      })
      expect(frame.getSnapshot()).toEqual({
        theme: "dark",
        dir: "rtl",
        inputOverride: "coarse",
        remountKey: 2,
        syncSeq: 1,
      })

      const invalidPayloads: unknown[] = [
        null,
        { type: "other:event" },
        {
          type: "shadcn-extended:preview-sync",
          inputCapability: "invalid-input",
        },
        { type: "shadcn-extended:preview-sync", theme: "system" },
        { type: "shadcn-extended:preview-sync", dir: "ttb" },
        { type: "shadcn-extended:preview-sync", resetNonce: -1 },
        { type: "shadcn-extended:preview-sync", resetNonce: 1.5 },
        { type: "shadcn-extended:preview-sync", ping: "yes" },
      ]

      for (const data of invalidPayloads) {
        channel.deliverToFrame({ data })
      }

      expect(frame.getSnapshot()).toEqual({
        theme: "dark",
        dir: "rtl",
        inputOverride: "coarse",
        remountKey: 2,
        syncSeq: 1,
      })
    } finally {
      stopFrame()
    }
  })

  it("enforces monotonic resetNonce on the frame bridge so stale lower nonces never regress remountKey", () => {
    const channel = createMemoryPreviewChannel()
    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_FRAME_STATE,
    })
    frame.setTelemetryReader(() => ({
      width: 768,
      breakpoint: "md",
      inputCapability: "fine",
      surface: "dialog",
    }))
    const stopFrame = frame.start()

    try {
      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-sync",
          theme: "dark",
          resetNonce: 2,
        },
      })
      expect(frame.getSnapshot()).toMatchObject({
        theme: "dark",
        remountKey: 2,
        syncSeq: 1,
      })

      // Duplicate resetNonce does not remount
      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-sync",
          resetNonce: 2,
        },
      })
      expect(frame.getSnapshot().remountKey).toBe(2)

      // Stale/lower resetNonce (e.g. 1 or 0) never regresses remountKey
      const outboundBeforeStalePing = channel.frameOutbound.length
      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-sync",
          dir: "rtl",
          resetNonce: 1,
          ping: true,
        },
      })
      expect(frame.getSnapshot()).toMatchObject({
        theme: "dark",
        dir: "rtl",
        remountKey: 2,
      })
      expect(channel.frameOutbound.length).toBeGreaterThan(
        outboundBeforeStalePing,
      )

      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-sync",
          resetNonce: 0,
        },
      })
      expect(frame.getSnapshot().remountKey).toBe(2)

      // Strictly higher resetNonce still advances remountKey
      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-sync",
          resetNonce: 3,
        },
      })
      expect(frame.getSnapshot().remountKey).toBe(3)
    } finally {
      stopFrame()
    }
  })

  it("accepts anchor edges and rejects swipe tokens, prototype keys, and malformed preview-state payloads on the host bridge", () => {
    const channel = createMemoryPreviewChannel()
    const received: unknown[] = []
    const host = createPreviewHostBridge(channel.hostEndpoint, {
      sync: DEFAULT_SYNC,
      onTelemetryChange: (msg) => received.push(msg),
    })
    const stopHost = host.start()

    try {
      const baseState = {
        type: "shadcn-extended:preview-state",
        width: 375,
        breakpoint: "base",
        inputCapability: "coarse",
        surface: "drawer",
      }

      for (const edge of ["top", "bottom", "left", "right"] as const) {
        channel.deliverToHost({ data: { ...baseState, edge } })
        expect(host.getSnapshot().telemetry).toEqual({ ...baseState, edge })
      }
      expect(received).toHaveLength(4)

      for (const edge of ["up", "down", "constructor", "__proto__", null]) {
        channel.deliverToHost({ data: { ...baseState, edge } })
      }
      for (const badState of [
        { ...baseState, width: -10 },
        { ...baseState, width: Number.NaN },
        { ...baseState, breakpoint: "huge" },
        { ...baseState, inputCapability: "pen" },
        { ...baseState, surface: "   " },
        { ...baseState, openingMode: "manual" },
        { ...baseState, deferred: "unknown" },
        { ...baseState, sessionNonce: -1 },
      ]) {
        channel.deliverToHost({ data: badState })
      }

      // None of the invalid payloads mutated telemetry or notified listeners
      expect(received).toHaveLength(4)
      expect(host.getSnapshot().telemetry).toEqual({
        ...baseState,
        edge: "right",
      })
    } finally {
      stopHost()
    }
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
    expect(snapPreviewWidth(370, { snap: false })).toBe(370)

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

    for (const badWidth of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      0,
      -120,
    ]) {
      expect(
        computePreviewScale({
          requestedWidth: badWidth,
          availableWidth: 375,
          requestedHeight: 480,
        }),
      ).toEqual({
        requestedWidth: 375,
        availableWidth: 375,
        scale: 1,
        scaledWidth: 375,
        scaledHeight: 480,
        zoomPercent: 100,
        isScaled: false,
      })
    }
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

describe("preview stage mode profile, telemetry readout & pure viewport transitions", () => {
  it("resolves standard vs studio preview mode once into complete declarative profiles", () => {
    const standard = resolvePreviewStageProfile("standard")
    expect(resolvePreviewStageProfile()).toEqual(standard)
    expect(standard).toEqual({
      mode: "standard",
      maxWidth: PREVIEW_MAX_WIDTH,
      matchFrameWidth: false,
      resetPolicy: "remount-frame",
      allowExactWidthInput: false,
      telemetryDisplay: "badge",
      showOpenInNewTab: true,
      showPresetIcons: true,
      resetButton: {
        visibility: "always",
        label: "Reset",
        ariaLabel: "Reset preview",
      },
    })

    const studio = resolvePreviewStageProfile("studio")
    expect(studio).toEqual({
      mode: "studio",
      maxWidth: STUDIO_MAX_WIDTH,
      matchFrameWidth: true,
      resetPolicy: "clear-overrides",
      allowExactWidthInput: true,
      telemetryDisplay: "status",
      showOpenInNewTab: false,
      showPresetIcons: false,
      resetButton: {
        visibility: "when-overridden",
        label: "Clear overrides",
        ariaLabel: "Clear overrides",
      },
    })
  })

  it("formats badge vs status telemetry readouts including openingMode and deferred Surface copy", () => {
    const standard = resolvePreviewStageProfile("standard")
    const studio = resolvePreviewStageProfile("studio")

    expect(
      formatPreviewTelemetryReadout({
        profile: standard,
        telemetry: null,
        previewReady: false,
        requestedWidth: null,
      }),
    ).toEqual({
      kind: "badge",
      text: "connecting…",
      widthLabel: "Auto",
    })

    expect(
      formatPreviewTelemetryReadout({
        profile: standard,
        telemetry: null,
        previewReady: true,
        requestedWidth: 768,
      }),
    ).toEqual({
      kind: "badge",
      text: "ready",
      widthLabel: "768px",
    })

    const sampleTelemetry = {
      type: "shadcn-extended:preview-state" as const,
      width: 375,
      breakpoint: "base" as const,
      inputCapability: "coarse" as const,
      surface: "drawer",
      edge: "bottom" as const,
    }

    expect(
      formatPreviewTelemetryReadout({
        profile: standard,
        telemetry: sampleTelemetry,
        previewReady: true,
        requestedWidth: null,
      }),
    ).toEqual({
      kind: "badge",
      text: "base · Drawer (bottom)",
      widthLabel: "375px",
    })

    expect(
      formatPreviewTelemetryReadout({
        profile: studio,
        telemetry: null,
        previewReady: true,
      }),
    ).toEqual({
      kind: "status",
      headline: "connecting…",
      openingModeNote: null,
      deferredNote: null,
    })

    expect(
      formatPreviewTelemetryReadout({
        profile: studio,
        telemetry: {
          ...sampleTelemetry,
          openingMode: "staged",
          deferred: "composition",
        },
        previewReady: true,
      }),
    ).toEqual({
      kind: "status",
      headline: "375 px · base · Drawer (bottom)",
      openingModeNote: "Apply required now. Next opening saves immediately.",
      deferredNote: "Finish composing text to change the Surface.",
    })

    expect(
      formatPreviewTelemetryReadout({
        profile: studio,
        telemetry: {
          ...sampleTelemetry,
          openingMode: "immediate",
          deferred: "popup",
        },
        previewReady: true,
      }),
    ).toEqual({
      kind: "status",
      headline: "375 px · base · Drawer (bottom)",
      openingModeNote: "Changes save immediately. Next opening requires Apply.",
      deferredNote: "Close the nested popup to change the Surface.",
    })

    expect(
      formatPreviewTelemetryReadout({
        profile: studio,
        telemetry: { ...sampleTelemetry, deferred: "gesture" },
        previewReady: true,
      }).kind === "status"
        ? formatPreviewTelemetryReadout({
            profile: studio,
            telemetry: { ...sampleTelemetry, deferred: "gesture" },
            previewReady: true,
          })
        : null,
    ).toMatchObject({
      deferredNote: "Release the pointer to change the Surface.",
    })

    expect(
      formatPreviewTelemetryReadout({
        profile: studio,
        telemetry: { ...sampleTelemetry, deferred: "embed" },
        previewReady: true,
      }),
    ).toMatchObject({
      deferredNote: "The Surface will change when the embedded content closes.",
    })
  })

  it("models pure preset selection, exact width input, drag delta, keyboard stepping, viewport metrics, and mode-aware override reset", () => {
    const standard = resolvePreviewStageProfile("standard")
    const studio = resolvePreviewStageProfile("studio")

    // Preset selection clears custom width
    const mdPreset = selectPreviewPreset("md")
    expect(mdPreset).toEqual({ selectedPreset: "md", customWidth: null })
    expect(
      resolvePreviewViewportMetrics({
        selection: mdPreset,
        availableWidth: 900,
        tierHeight: 480,
        telemetry: null,
      }),
    ).toMatchObject({
      requestedWidth: 768,
      effectiveWidthPx: 768,
      activeBreakpoint: "md",
      activePreset: "md",
      frameBoxWidth: "768px",
    })

    // Exact width input is rejected in standard mode and clamped in studio mode
    expect(setExactPreviewWidth(mdPreset, 1550, standard)).toBe(mdPreset)
    expect(setExactPreviewWidth(mdPreset, Number.NaN, studio)).toBe(mdPreset)
    const studioExact = setExactPreviewWidth(mdPreset, 1550, studio)
    expect(studioExact).toEqual({ selectedPreset: "md", customWidth: 1550 })
    expect(setExactPreviewWidth(mdPreset, 2000, studio).customWidth).toBe(
      STUDIO_MAX_WIDTH,
    )
    expect(setExactPreviewWidth(mdPreset, 100, studio).customWidth).toBe(
      PREVIEW_MIN_WIDTH,
    )

    // Drag session & delta (centered doubles deltaX; uncentered uses 1x; Alt disables snapping)
    const centeredDrag = beginPreviewDragSession({
      pointerX: 500,
      requestedWidth: 768,
      availableWidth: 1000,
      profile: standard,
    })
    expect(centeredDrag).toEqual({
      pointerX: 500,
      startWidth: 768,
      isCentered: true,
    })
    // 768 + (-64 * 2) = 640 (exact detent), 768 + (-62 * 2) = 644 -> snaps to 640
    expect(
      applyPreviewDragDelta(INITIAL_PREVIEW_VIEWPORT, centeredDrag, {
        pointerX: 438,
        profile: standard,
      }),
    ).toEqual({ selectedPreset: "auto", customWidth: 640 })
    expect(
      applyPreviewDragDelta(INITIAL_PREVIEW_VIEWPORT, centeredDrag, {
        pointerX: 438,
        altKey: true,
        profile: standard,
      }),
    ).toEqual({ selectedPreset: "auto", customWidth: 644 })

    const uncenteredDrag = beginPreviewDragSession({
      pointerX: 500,
      requestedWidth: 1024,
      availableWidth: 600,
      profile: studio,
    })
    expect(uncenteredDrag.isCentered).toBe(false)
    expect(
      applyPreviewDragDelta(INITIAL_PREVIEW_VIEWPORT, uncenteredDrag, {
        pointerX: 1050,
        altKey: true,
        profile: studio,
      }).customWidth,
    ).toBe(1574)

    // Keyboard stepping honors standard vs studio maxWidth and ignores unrelated keys
    expect(
      applyPreviewResizeKey(mdPreset, {
        key: "ArrowRight",
        effectiveWidthPx: 768,
        profile: standard,
      }),
    ).toEqual({ selectedPreset: "md", customWidth: 784 })
    expect(
      applyPreviewResizeKey(mdPreset, {
        key: "ArrowLeft",
        shiftKey: true,
        effectiveWidthPx: 768,
        profile: standard,
      }),
    ).toEqual({ selectedPreset: "md", customWidth: 704 })
    expect(
      applyPreviewResizeKey(mdPreset, {
        key: "Home",
        effectiveWidthPx: 768,
        profile: studio,
      }),
    ).toEqual({ selectedPreset: "md", customWidth: PREVIEW_MIN_WIDTH })
    expect(
      applyPreviewResizeKey(mdPreset, {
        key: "End",
        effectiveWidthPx: 768,
        profile: standard,
      }),
    ).toEqual({ selectedPreset: "md", customWidth: PREVIEW_MAX_WIDTH })
    expect(
      applyPreviewResizeKey(mdPreset, {
        key: "End",
        effectiveWidthPx: 768,
        profile: studio,
      }),
    ).toEqual({ selectedPreset: "md", customWidth: STUDIO_MAX_WIDTH })
    expect(
      applyPreviewResizeKey(mdPreset, {
        key: "Escape",
        effectiveWidthPx: 768,
        profile: standard,
      }),
    ).toBeNull()

    // Mode-aware override reset: standard increments resetNonce; studio clears overrides without remounting
    const overridden = {
      theme: "dark" as const,
      dir: "rtl" as const,
      inputCapability: "coarse" as const,
      resetNonce: 3,
    }
    expect(applyPreviewOverrideReset(overridden, standard)).toEqual({
      theme: null,
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 4,
    })
    expect(applyPreviewOverrideReset(overridden, studio)).toEqual({
      theme: null,
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 3,
    })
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

    expect(resolvePreviewSyncState(modified, globalTheme)).toEqual({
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
    expect(resolvePreviewSyncState(reset, globalTheme)).toEqual({
      theme: "dark",
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 2,
    })
    expect(modified.resetNonce).toBe(1)
  })
})

describe("symmetric host ↔ frame handshake, live sync, reload replay & lazy payloads", () => {
  it("syncs pending overrides and custom payload on frame ready, preserves remountKey on theme/dir changes, and replays after iframe reload", () => {
    const channel = createMemoryPreviewChannel({ attached: false })
    let observation: PreviewViewportObservation = {
      width: 375,
      breakpoint: "base",
      inputCapability: "coarse",
      surface: "drawer",
      edge: "bottom",
    }
    const onTelemetryChange = vi.fn()
    const initialSync = resolvePreviewSyncState(
      {
        theme: "dark",
        dir: "rtl",
        inputCapability: "coarse",
        resetNonce: 1,
      },
      "light",
    )

    const host = createPreviewHostBridge(channel.hostEndpoint, {
      sync: initialSync,
      customPayload: { recipe: "initial", sessionNonce: 1 },
      onTelemetryChange,
    })
    const stopHost = host.start()
    // Lazy iframe not attached yet — host sends nothing until peer attaches
    expect(channel.hostOutbound).toEqual([])
    expect(host.getSnapshot().ready).toBe(false)

    // Iframe attaches and boots
    channel.setFrameAttached(true)
    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_FRAME_STATE,
    })
    frame.setTelemetryReader(() => observation)
    const stopFrame = frame.start()

    try {
      expect(host.getSnapshot().ready).toBe(true)
      expect(frame.getSnapshot()).toEqual({
        theme: "dark",
        dir: "rtl",
        inputOverride: "coarse",
        remountKey: 1,
        syncSeq: 1,
      })
      // Buffered custom payload is immediately available even before any lazy child subscribes
      expect(frame.getCustomPayload()).toEqual({
        recipe: "initial",
        sessionNonce: 1,
      })
      expect(host.getSnapshot().telemetry).toEqual({
        type: "shadcn-extended:preview-state",
        width: 375,
        breakpoint: "base",
        inputCapability: "coarse",
        surface: "drawer",
        edge: "bottom",
      })
      expect(onTelemetryChange).toHaveBeenCalledTimes(1)

      // Live theme/dir update syncs without advancing remountKey (ADR-0023 preserves open overlays)
      const themeChangedSync = resolvePreviewSyncState(
        {
          theme: "light",
          dir: "ltr",
          inputCapability: "fine",
          resetNonce: 1,
        },
        "light",
      )
      host.configure({
        sync: themeChangedSync,
        customPayload: { recipe: "updated", sessionNonce: 2 },
        onTelemetryChange,
      })
      expect(frame.getSnapshot().theme).toBe("light")
      expect(frame.getSnapshot().dir).toBe("ltr")
      expect(frame.getSnapshot().inputOverride).toBe("fine")
      expect(frame.getSnapshot().remountKey).toBe(1)
      expect(frame.getCustomPayload()).toEqual({
        recipe: "updated",
        sessionNonce: 2,
      })

      // Advancing resetNonce bumps remountKey once; repeating it does not remount
      const resetSync = resolvePreviewSyncState(
        resetPreviewOverrides({
          theme: "light",
          dir: "ltr",
          inputCapability: "fine",
          resetNonce: 1,
        }),
        "dark",
      )
      host.configure({
        sync: resetSync,
        customPayload: { recipe: "updated", sessionNonce: 2 },
        onTelemetryChange,
      })
      expect(frame.getSnapshot().remountKey).toBe(2)
      expect(frame.getSnapshot().theme).toBe("dark")

      // Simulate iframe reload: brand-new frame boots and sends preview-ready while host is already ready
      stopFrame()
      const reloadedFrame = createPreviewFrameBridge(channel.frameEndpoint, {
        resolveInitialState: () => INITIAL_FRAME_STATE,
      })
      observation = {
        width: 1024,
        breakpoint: "lg",
        inputCapability: "fine",
        surface: "dialog",
      }
      reloadedFrame.setTelemetryReader(() => observation)
      const stopReloaded = reloadedFrame.start()
      try {
        expect(reloadedFrame.getSnapshot().theme).toBe("dark")
        expect(reloadedFrame.getSnapshot().dir).toBe("ltr")
        expect(reloadedFrame.getSnapshot().remountKey).toBe(2)
        expect(reloadedFrame.getCustomPayload()).toEqual({
          recipe: "updated",
          sessionNonce: 2,
        })
        expect(host.getSnapshot().telemetry).toEqual({
          type: "shadcn-extended:preview-state",
          width: 1024,
          breakpoint: "lg",
          inputCapability: "fine",
          surface: "dialog",
        })
      } finally {
        stopReloaded()
      }
    } finally {
      stopFrame()
      stopHost()
    }
  })

  it("filters Studio telemetry by sessionNonce and width, clears stale telemetry on session change, and publishes frame metadata without DOM scraping", async () => {
    const channel = createMemoryPreviewChannel()
    let expectedWidth = 800
    let observedWidth = 800
    const onTelemetryChange = vi.fn()

    const host = createPreviewHostBridge(channel.hostEndpoint, {
      sync: DEFAULT_SYNC,
      expectedSession: 4,
      getExpectedWidth: () => expectedWidth,
      onTelemetryChange,
    })
    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_FRAME_STATE,
    })
    frame.setTelemetryReader(() => ({
      width: observedWidth,
      breakpoint: "md",
      inputCapability: "fine",
      surface: "drawer",
      edge: "bottom",
    }))

    const stopHost = host.start()
    const stopFrame = frame.start()
    const stageOwner = Symbol("studio-stage-4")
    const nextStageOwner = Symbol("studio-stage-5")

    try {
      // Initial report without sessionNonce is rejected by host
      expect(host.getSnapshot().telemetry).toBeNull()
      expect(onTelemetryChange).not.toHaveBeenCalled()

      // Stale sessionNonce (3) is rejected
      frame.setMetadata(stageOwner, {
        sessionNonce: 3,
        deferred: "composition",
      })
      expect(host.getSnapshot().telemetry).toBeNull()
      expect(onTelemetryChange).not.toHaveBeenCalled()

      // Matching session (4) with stale width (768 !== 800) is rejected
      observedWidth = 768
      frame.setMetadata(stageOwner, {
        sessionNonce: 4,
        deferred: "composition",
        openingMode: "staged",
      })
      expect(host.getSnapshot().telemetry).toBeNull()
      expect(onTelemetryChange).not.toHaveBeenCalled()

      // Matching session (4) and width (800) is accepted with deferred + openingMode
      observedWidth = 800
      frame.refreshTelemetry()
      expect(host.getSnapshot().telemetry).toEqual({
        type: "shadcn-extended:preview-state",
        width: 800,
        breakpoint: "md",
        inputCapability: "fine",
        surface: "drawer",
        edge: "bottom",
        sessionNonce: 4,
        deferred: "composition",
        openingMode: "staged",
      })
      expect(onTelemetryChange).toHaveBeenCalledTimes(1)

      // Advancing expectedSession on host immediately clears stale telemetry in one canonical owner
      host.configure({
        sync: DEFAULT_SYNC,
        expectedSession: 5,
        getExpectedWidth: () => expectedWidth,
        onTelemetryChange,
      })
      expect(host.getSnapshot().telemetry).toBeNull()

      // Remount handoff (clear old owner -> set new owner in same tick) emits session 5 without an undefined gap
      const outboundBeforeHandoff = channel.frameOutbound.length
      frame.clearMetadata(stageOwner)
      frame.setMetadata(nextStageOwner, { sessionNonce: 5 })
      await Promise.resolve()
      expect(channel.frameOutbound.slice(outboundBeforeHandoff)).toHaveLength(1)
      expect(host.getSnapshot().telemetry).toMatchObject({
        width: 800,
        sessionNonce: 5,
      })
      expect(host.getSnapshot().telemetry?.deferred).toBeUndefined()
      expect(host.getSnapshot().telemetry?.openingMode).toBeUndefined()

      // Direct Playwright wire message (matching studio-surfaces.ts) is accepted cleanly
      const directPayload = { content: { id: "form" }, sessionNonce: 6 }
      channel.deliverToFrame({
        data: {
          type: "shadcn-extended:preview-custom-payload",
          payload: directPayload,
        },
      })
      expect(frame.getCustomPayload()).toEqual(directPayload)

      // Unmounting metadata owner with no replacement clears metadata on microtask
      expectedWidth = 800
      host.configure({
        sync: DEFAULT_SYNC,
        expectedSession: undefined,
        getExpectedWidth: () => expectedWidth,
        onTelemetryChange,
      })
      frame.clearMetadata(nextStageOwner)
      await Promise.resolve()
      expect(host.getSnapshot().telemetry?.sessionNonce).toBeUndefined()
    } finally {
      stopFrame()
      stopHost()
    }
  })

  it("clears host telemetry when clearMetadata is followed same-tick by setMetadata({}) from a new owner", async () => {
    const channel = createMemoryPreviewChannel()
    const host = createPreviewHostBridge(channel.hostEndpoint, {
      sync: DEFAULT_SYNC,
    })
    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_FRAME_STATE,
    })
    frame.setTelemetryReader(() => ({
      width: 800,
      breakpoint: "md",
      inputCapability: "fine",
      surface: "drawer",
      edge: "bottom",
    }))

    const stopHost = host.start()
    const stopFrame = frame.start()
    const ownerA = Symbol("owner-a")
    const ownerB = Symbol("owner-b")

    try {
      frame.setMetadata(ownerA, {
        sessionNonce: 4,
        deferred: "composition",
        openingMode: "staged",
      })
      expect(host.getSnapshot().telemetry).toMatchObject({
        sessionNonce: 4,
        deferred: "composition",
        openingMode: "staged",
      })

      const outboundBeforeHandoff = channel.frameOutbound.length
      frame.clearMetadata(ownerA)
      frame.setMetadata(ownerB, {})
      await Promise.resolve()

      expect(channel.frameOutbound.slice(outboundBeforeHandoff)).toHaveLength(1)
      expect(host.getSnapshot().telemetry?.sessionNonce).toBeUndefined()
      expect(host.getSnapshot().telemetry?.deferred).toBeUndefined()
      expect(host.getSnapshot().telemetry?.openingMode).toBeUndefined()
    } finally {
      stopFrame()
      stopHost()
    }
  })

  it("marks host ready and delivers current customPayload without exposing stale telemetry when an eager frame reports a stale session or width before ready", () => {
    // 1. Eager frame already running session 1; host advances to session 2 before ready
    const channel = createMemoryPreviewChannel({ attached: false })
    const onTelemetryChange = vi.fn()
    const payloadV1 = { recipe: "v1", sessionNonce: 1 }
    const payloadV2 = { recipe: "v2", sessionNonce: 2 }

    const frame = createPreviewFrameBridge(channel.frameEndpoint, {
      resolveInitialState: () => INITIAL_FRAME_STATE,
    })
    const stageOwner = Symbol("eager-stage")
    frame.setTelemetryReader(() => ({
      width: 800,
      breakpoint: "md",
      inputCapability: "fine",
      surface: "drawer",
      edge: "bottom",
    }))
    // Frame boots before host subscribes (PREVIEW_READY_TYPE is missed)
    const stopFrame = frame.start()
    frame.setMetadata(stageOwner, { sessionNonce: 1 })

    const host = createPreviewHostBridge(channel.hostEndpoint, {
      sync: DEFAULT_SYNC,
      expectedSession: 1,
      customPayload: payloadV1,
      onTelemetryChange,
    })
    const stopHost = host.start()
    const unsubscribePayload = frame.subscribeCustomPayload(() => {
      const payload = frame.getCustomPayload()
      if (
        typeof payload === "object" &&
        payload !== null &&
        "sessionNonce" in payload &&
        typeof payload.sessionNonce === "number"
      ) {
        frame.setMetadata(stageOwner, { sessionNonce: payload.sessionNonce })
      }
    })

    try {
      // Host advances expectedSession to 2 while snapshot.ready is still false
      host.configure({
        sync: DEFAULT_SYNC,
        expectedSession: 2,
        customPayload: payloadV2,
        onTelemetryChange,
      })
      expect(host.getSnapshot()).toEqual({ ready: false, telemetry: null })

      // Frame attaches and reports stale session 1 telemetry
      channel.setFrameAttached(true)
      frame.refreshTelemetry({ force: true })

      // Host must become ready, deliver session 2 payload, never expose session 1 telemetry,
      // and then accept the frame's session 2 telemetry reply.
      expect(host.getSnapshot().ready).toBe(true)
      expect(frame.getCustomPayload()).toEqual(payloadV2)
      expect(host.getSnapshot().telemetry).toMatchObject({
        width: 800,
        sessionNonce: 2,
      })
      expect(onTelemetryChange).toHaveBeenCalledTimes(1)
      expect(onTelemetryChange).toHaveBeenCalledWith(
        expect.objectContaining({ sessionNonce: 2 }),
      )
    } finally {
      unsubscribePayload()
      stopFrame()
      stopHost()
    }

    // 2. Width mismatch before snapshot.ready === true also marks ready and delivers payload without exposing stale width
    const widthChannel = createMemoryPreviewChannel({ attached: false })
    const onWidthTelemetry = vi.fn()
    const widthPayload = { recipe: "width-800" }
    const widthHost = createPreviewHostBridge(widthChannel.hostEndpoint, {
      sync: DEFAULT_SYNC,
      customPayload: widthPayload,
      getExpectedWidth: () => 800,
      onTelemetryChange: onWidthTelemetry,
    })
    const stopWidthHost = widthHost.start()

    try {
      widthChannel.setFrameAttached(true)
      widthChannel.deliverToHost({
        data: {
          type: "shadcn-extended:preview-state",
          width: 375,
          breakpoint: "base",
          inputCapability: "coarse",
          surface: "drawer",
        },
      })
      expect(widthHost.getSnapshot()).toEqual({ ready: true, telemetry: null })
      expect(onWidthTelemetry).not.toHaveBeenCalled()
      expect(widthChannel.hostOutbound).toContainEqual({
        type: "shadcn-extended:preview-custom-payload",
        payload: widthPayload,
      })
    } finally {
      stopWidthHost()
    }
  })

  it("flushes pending sync updates when host becomes ready via preview-state on both accepted telemetry and markReadyWithoutTelemetry paths without duplicating unchanged sync", () => {
    const createQueuedChannel = () => {
      const origin = "https://docs.shadcn-extended.dev"
      const hostPeer = { role: "host" } as const
      const framePeer = { role: "frame" } as const
      const hostToFrame: unknown[] = []
      const frameToHost: unknown[] = []
      const hostOutbound: unknown[] = []
      let hostListener:
        | ((envelope: {
            origin: string
            source: unknown
            data: unknown
          }) => void)
        | null = null
      let frameListener:
        | ((envelope: {
            origin: string
            source: unknown
            data: unknown
          }) => void)
        | null = null

      const deliverNextToFrame = () => {
        if (hostToFrame.length === 0) return false
        const data = hostToFrame.shift()
        frameListener?.({ origin, source: hostPeer, data })
        return true
      }

      const deliverNextToHost = () => {
        if (frameToHost.length === 0) return false
        const data = frameToHost.shift()
        hostListener?.({ origin, source: framePeer, data })
        return true
      }

      const drainAll = () => {
        let progressed = true
        while (progressed) {
          progressed = false
          while (deliverNextToFrame()) {
            progressed = true
          }
          while (deliverNextToHost()) {
            progressed = true
          }
        }
      }

      return {
        hostOutbound,
        deliverNextToFrame,
        deliverNextToHost,
        drainAll,
        hostEndpoint: {
          origin,
          peer: () => framePeer,
          postMessage(msg: unknown) {
            const cloned = structuredClone(msg)
            hostOutbound.push(cloned)
            hostToFrame.push(cloned)
          },
          subscribe(
            listener: (envelope: {
              origin: string
              source: unknown
              data: unknown
            }) => void,
          ) {
            hostListener = listener
            return () => {
              if (hostListener === listener) hostListener = null
            }
          },
        },
        frameEndpoint: {
          origin,
          peer: () => hostPeer,
          postMessage(msg: unknown) {
            frameToHost.push(structuredClone(msg))
          },
          subscribe(
            listener: (envelope: {
              origin: string
              source: unknown
              data: unknown
            }) => void,
          ) {
            frameListener = listener
            return () => {
              if (frameListener === listener) frameListener = null
            }
          },
        },
      }
    }

    // 1. Accepted telemetry path: frame boots early, PREVIEW_READY is dropped before host starts,
    // host.start() sends ping(light), host.configure(dark/rtl/coarse/resetNonce:1) runs while !ready,
    // then frame's initial PREVIEW_STATE transitions host ready: false -> true.
    {
      const q = createQueuedChannel()
      const frame = createPreviewFrameBridge(q.frameEndpoint, {
        resolveInitialState: () => INITIAL_FRAME_STATE,
      })
      frame.setTelemetryReader(() => ({
        width: 768,
        breakpoint: "md",
        inputCapability: "fine",
        surface: "dialog",
      }))
      const stopFrame = frame.start()
      // Drop initial PREVIEW_READY before host subscribes; leave PREVIEW_STATE queued
      expect(q.deliverNextToHost()).toBe(true)

      const host = createPreviewHostBridge(q.hostEndpoint, {
        sync: DEFAULT_SYNC,
        customPayload: "p1",
      })
      const stopHost = host.start()
      try {
        expect(host.getSnapshot().ready).toBe(false)
        host.configure({
          sync: {
            theme: "dark",
            dir: "rtl",
            inputCapability: "coarse",
            resetNonce: 1,
          },
          customPayload: "p2",
        })

        // Deliver host's initial ping(light) + payload(p1), then deliver queued PREVIEW_STATE to host
        q.drainAll()

        expect(host.getSnapshot().ready).toBe(true)
        expect(frame.getSnapshot()).toMatchObject({
          theme: "dark",
          dir: "rtl",
          inputOverride: "coarse",
          remountKey: 1,
        })
        expect(frame.getCustomPayload()).toBe("p2")
      } finally {
        stopHost()
        stopFrame()
      }
    }

    // 2. markReadyWithoutTelemetry path: mismatched expectedSession / width transitions host ready
    // and still flushes pending sync state without exposing stale telemetry.
    {
      const q = createQueuedChannel()
      const frame = createPreviewFrameBridge(q.frameEndpoint, {
        resolveInitialState: () => INITIAL_FRAME_STATE,
      })
      const owner = Symbol("stale-session")
      frame.setTelemetryReader(() => ({
        width: 375,
        breakpoint: "base",
        inputCapability: "coarse",
        surface: "drawer",
      }))
      const stopFrame = frame.start()
      // Drop initial PREVIEW_READY and PREVIEW_STATE before host starts
      expect(q.deliverNextToHost()).toBe(true)
      expect(q.deliverNextToHost()).toBe(true)
      // Frame queues a PREVIEW_STATE with stale sessionNonce: 1
      frame.setMetadata(owner, { sessionNonce: 1 })

      const onTelemetryChange = vi.fn()
      const host = createPreviewHostBridge(q.hostEndpoint, {
        sync: DEFAULT_SYNC,
        expectedSession: 2,
        getExpectedWidth: () => 800,
        onTelemetryChange,
      })
      const stopHost = host.start()
      try {
        host.configure({
          sync: {
            theme: "dark",
            dir: "rtl",
            inputCapability: "fine",
            resetNonce: 2,
          },
          expectedSession: 2,
          getExpectedWidth: () => 800,
          onTelemetryChange,
        })

        q.drainAll()

        expect(host.getSnapshot()).toEqual({ ready: true, telemetry: null })
        expect(onTelemetryChange).not.toHaveBeenCalled()
        expect(frame.getSnapshot()).toMatchObject({
          theme: "dark",
          dir: "rtl",
          inputOverride: "fine",
          remountKey: 2,
        })
      } finally {
        stopHost()
        stopFrame()
      }
    }

    // 3. Unchanged sync since ping does NOT emit a duplicate preview-sync when PREVIEW_STATE arrives
    {
      const q = createQueuedChannel()
      const frame = createPreviewFrameBridge(q.frameEndpoint, {
        resolveInitialState: () => INITIAL_FRAME_STATE,
      })
      frame.setTelemetryReader(() => ({
        width: 768,
        breakpoint: "md",
        inputCapability: "fine",
        surface: "dialog",
      }))
      const stopFrame = frame.start()
      // Drop initial PREVIEW_READY; keep PREVIEW_STATE queued
      expect(q.deliverNextToHost()).toBe(true)

      const host = createPreviewHostBridge(q.hostEndpoint, {
        sync: {
          theme: "dark",
          dir: "ltr",
          inputCapability: "auto",
          resetNonce: 0,
        },
      })
      const stopHost = host.start()
      try {
        q.drainAll()

        expect(host.getSnapshot().ready).toBe(true)
        const syncPosts = q.hostOutbound.filter(
          (msg) =>
            typeof msg === "object" &&
            msg !== null &&
            (msg as Record<string, unknown>).type ===
              "shadcn-extended:preview-sync",
        )
        expect(syncPosts).toHaveLength(1)
        expect(frame.getSnapshot()).toMatchObject({
          theme: "dark",
          syncSeq: 1,
        })
      } finally {
        stopHost()
        stopFrame()
      }
    }
  })
})
