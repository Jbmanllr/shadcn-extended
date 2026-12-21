// @vitest-environment jsdom
import { act, StrictMode, useEffect } from "react"
import { expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../../tests/setup/react-client"
import { ComponentPreview } from "../../../../src/components/component-preview"
import {
  createPreviewFrameBridge,
  createPreviewHostBridge,
  type PreviewDeferredReason,
  type PreviewFrameBridge,
  type PreviewOpeningMode,
  type PreviewRuntimeState,
} from "../../../../src/lib/preview/bridge"
import { createMemoryPreviewChannel } from "../../infra/memory-preview-channel"
import {
  PreviewFrameBridgeProvider,
  usePreviewCustomPayload,
  usePreviewFrameMetadata,
} from "../../../../src/lib/preview/react"
import { INITIAL_ADAPTIVE_BUILDER_CONFIG } from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { AdaptiveBuilderPreviewFrame } from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-stage"

const INITIAL_FRAME_STATE: PreviewRuntimeState = {
  theme: "light",
  dir: "ltr",
  inputOverride: "auto",
  remountKey: 0,
  syncSeq: 0,
}

interface DemoPayload {
  readonly label: string
  readonly sessionNonce: number
  readonly deferred?: PreviewDeferredReason | undefined
  readonly openingMode?: PreviewOpeningMode | undefined
}

function isDemoPayload(value: unknown): value is DemoPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Record<string, unknown>).label === "string" &&
    typeof (value as Record<string, unknown>).sessionNonce === "number"
  )
}

function LazyChildFrame() {
  const payload = usePreviewCustomPayload()
  const active = isDemoPayload(payload)
    ? payload
    : { label: "fallback", sessionNonce: 0 }

  usePreviewFrameMetadata({
    sessionNonce: active.sessionNonce,
    deferred: active.deferred,
    openingMode: active.openingMode,
  })

  return (
    <div
      data-testid="lazy-frame-child"
      data-preview-session={active.sessionNonce}
    >
      {active.label}
    </div>
  )
}

function FrameShell({
  bridge,
  showLazyChild,
}: {
  readonly bridge: PreviewFrameBridge
  readonly showLazyChild: boolean
}) {
  useEffect(() => bridge.start(), [bridge])

  return (
    <PreviewFrameBridgeProvider bridge={bridge}>
      {showLazyChild ? <LazyChildFrame /> : <div>Loading…</div>}
    </PreviewFrameBridgeProvider>
  )
}

function countReadyMessages(messages: readonly unknown[]): number {
  return messages.filter(
    (msg) =>
      typeof msg === "object" &&
      msg !== null &&
      (msg as Record<string, unknown>).type === "shadcn-extended:preview-ready",
  ).length
}

it("delivers buffered customPayload and publishes typed metadata when a lazy child mounts after preview-ready without a second window listener or spoofed ready", async ({
  onTestFinished,
}) => {
  const addWindowListener = vi.spyOn(window, "addEventListener")
  onTestFinished(() => {
    vi.restoreAllMocks()
  })

  const channel = createMemoryPreviewChannel()
  const firstPayload: DemoPayload = {
    label: "Studio Recipe 1",
    sessionNonce: 1,
    openingMode: "staged",
  }
  const secondPayload: DemoPayload = {
    label: "Studio Recipe 2",
    sessionNonce: 2,
    deferred: "composition",
  }

  const host = createPreviewHostBridge(channel.hostEndpoint, {
    sync: {
      theme: "dark",
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 0,
    },
    customPayload: firstPayload,
    expectedSession: 1,
  })
  const frame = createPreviewFrameBridge(channel.frameEndpoint, {
    resolveInitialState: () => INITIAL_FRAME_STATE,
  })
  frame.setTelemetryReader(() => ({
    width: 768,
    breakpoint: "md",
    inputCapability: "fine",
    surface: "popover",
  }))

  const stopHost = host.start()
  const root = createTestRoot()
  onTestFinished(() => {
    root.unmount()
    stopHost()
  })

  // Step 1: Frame route mounts while lazy child is still loading.
  // Host immediately receives preview-ready and posts firstPayload.
  await root.render(
    <StrictMode>
      <FrameShell bridge={frame} showLazyChild={false} />
    </StrictMode>,
  )
  const readyCountBeforeLazyMount = countReadyMessages(channel.frameOutbound)
  expect(readyCountBeforeLazyMount).toBeGreaterThanOrEqual(1)
  expect(host.getSnapshot().telemetry).toBeNull()

  // Step 2: Lazy child mounts AFTER firstPayload was already delivered.
  // It reads firstPayload immediately with zero extra window message listeners
  // and zero spoofed preview-ready messages.
  const messageListenersBefore = addWindowListener.mock.calls.filter(
    ([type]) => type === "message",
  ).length

  await root.render(
    <StrictMode>
      <FrameShell bridge={frame} showLazyChild />
    </StrictMode>,
  )

  const messageListenersAfter = addWindowListener.mock.calls.filter(
    ([type]) => type === "message",
  ).length

  expect(messageListenersAfter).toBe(messageListenersBefore)
  expect(countReadyMessages(channel.frameOutbound)).toBe(
    readyCountBeforeLazyMount,
  )
  expect(
    root.container.querySelector('[data-testid="lazy-frame-child"]')
      ?.textContent,
  ).toBe("Studio Recipe 1")
  expect(host.getSnapshot().telemetry).toEqual({
    type: "shadcn-extended:preview-state",
    width: 768,
    breakpoint: "md",
    inputCapability: "fine",
    surface: "popover",
    sessionNonce: 1,
    openingMode: "staged",
  })

  // Step 3: Host updates customPayload and expectedSession; child updates live
  act(() => {
    host.configure({
      sync: {
        theme: "dark",
        dir: "ltr",
        inputCapability: "auto",
        resetNonce: 0,
      },
      customPayload: secondPayload,
      expectedSession: 2,
    })
  })

  expect(
    root.container.querySelector('[data-testid="lazy-frame-child"]')
      ?.textContent,
  ).toBe("Studio Recipe 2")
  expect(host.getSnapshot().telemetry).toEqual({
    type: "shadcn-extended:preview-state",
    width: 768,
    breakpoint: "md",
    inputCapability: "fine",
    surface: "popover",
    sessionNonce: 2,
    deferred: "composition",
  })
})

it("mounts AdaptiveBuilderPreviewFrame from buffered Studio config, retains it across invalid payloads, and preserves data-preview-session", async ({
  onTestFinished,
}) => {
  const channel = createMemoryPreviewChannel()
  const studioConfig = {
    ...INITIAL_ADAPTIVE_BUILDER_CONFIG,
    sessionNonce: 3,
  }
  const host = createPreviewHostBridge(channel.hostEndpoint, {
    sync: {
      theme: "light",
      dir: "ltr",
      inputCapability: "auto",
      resetNonce: 0,
    },
    customPayload: studioConfig,
    expectedSession: 3,
  })
  const frame = createPreviewFrameBridge(channel.frameEndpoint, {
    resolveInitialState: () => INITIAL_FRAME_STATE,
  })
  frame.setTelemetryReader(() => ({
    width: 768,
    breakpoint: "md",
    inputCapability: "fine",
    surface: "drawer",
    edge: "right",
  }))

  const stopHost = host.start()
  const stopFrame = frame.start()
  const readyCountBeforeMount = countReadyMessages(channel.frameOutbound)
  const root = createTestRoot()
  onTestFinished(() => {
    root.unmount()
    stopFrame()
    stopHost()
  })

  await root.render(
    <PreviewFrameBridgeProvider bridge={frame}>
      <AdaptiveBuilderPreviewFrame />
    </PreviewFrameBridgeProvider>,
  )

  expect(countReadyMessages(channel.frameOutbound)).toBe(readyCountBeforeMount)
  expect(
    root.container.querySelector('[data-preview-session="3"]'),
  ).not.toBeNull()
  expect(host.getSnapshot().telemetry).toMatchObject({
    sessionNonce: 3,
    width: 768,
    breakpoint: "md",
    surface: "drawer",
    edge: "right",
  })

  // Malformed custom payload does not clobber the active Studio config
  act(() => {
    channel.deliverToFrame({
      data: {
        type: "shadcn-extended:preview-custom-payload",
        payload: { invalid: true },
      },
    })
  })
  expect(
    root.container.querySelector('[data-preview-session="3"]'),
  ).not.toBeNull()
})

it("renders standard vs studio ComponentPreview DOM, ARIA attributes, exact-width input, and reset controls from the resolved stage profile", async ({
  onTestFinished,
}) => {
  const root = createTestRoot()
  onTestFinished(() => {
    root.unmount()
  })

  await root.render(
    <ComponentPreview
      name="menu-list-demo"
      code="export function Demo() { return null }"
      eager
    />,
  )

  const standardToolbar = root.container.querySelector(
    '[data-slot="component-preview-toolbar"]',
  )
  expect(standardToolbar).not.toBeNull()
  const standardTelemetry = root.container.querySelector(
    '[data-slot="preview-telemetry"]',
  )
  expect(standardTelemetry?.getAttribute("aria-live")).toBe("polite")
  expect(standardTelemetry?.getAttribute("role")).toBeNull()
  expect(
    root.container.querySelector('[data-slot="preview-width-badge"]'),
  ).not.toBeNull()
  expect(
    root.container.querySelector('a[aria-label="Open preview in new tab"]'),
  ).not.toBeNull()
  expect(
    root.container.querySelector('input[aria-label="Preview width in pixels"]'),
  ).toBeNull()
  const standardReset = root.container.querySelector(
    '[data-slot="reset-preview-button"]',
  )
  expect(standardReset?.getAttribute("aria-label")).toBe("Reset preview")
  expect(standardReset?.textContent).toBe("Reset")
  expect(
    root.container
      .querySelector('[data-slot="preview-resize-handle"]')
      ?.getAttribute("aria-valuemax"),
  ).toBe("1440")

  await root.render(
    <ComponentPreview
      name="adaptive-builder"
      mode="studio"
      title="Adaptive Composer Live Preview"
      eager
    />,
  )

  const studioTelemetry = root.container.querySelector(
    '[data-slot="preview-telemetry"]',
  )
  expect(studioTelemetry?.getAttribute("role")).toBe("status")
  expect(studioTelemetry?.textContent).toBe("connecting…")
  expect(
    root.container.querySelector('[data-slot="preview-width-badge"]'),
  ).toBeNull()
  expect(
    root.container.querySelector('a[aria-label="Open preview in new tab"]'),
  ).toBeNull()
  const widthInput = root.container.querySelector<HTMLInputElement>(
    'input[aria-label="Preview width in pixels"]',
  )
  expect(widthInput?.max).toBe("1600")
  expect(
    root.container.querySelector('[data-slot="reset-preview-button"]'),
  ).toBeNull()
  expect(
    root.container
      .querySelector('[data-slot="preview-resize-handle"]')
      ?.getAttribute("aria-valuemax"),
  ).toBe("1600")
})

function createPointerLikeEvent(
  type: string,
  init: {
    readonly button?: number
    readonly clientX?: number
    readonly pointerId?: number
    readonly isPrimary?: boolean
  } = {},
): Event {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
  })
  Object.defineProperty(event, "pointerId", { value: init.pointerId ?? 1 })
  if (init.isPrimary !== undefined) {
    Object.defineProperty(event, "isPrimary", { value: init.isPrimary })
  }
  return event
}

it("ignores non-primary resize pointerdowns and clears preview-pointer-shield on lostpointercapture and window blur", async ({
  onTestFinished,
}) => {
  const root = createTestRoot()
  onTestFinished(() => {
    root.unmount()
  })

  await root.render(<ComponentPreview name="adaptive-demo" eager />)

  const handle = root.container.querySelector<HTMLDivElement>(
    '[data-slot="preview-resize-handle"]',
  )
  expect(handle).not.toBeNull()

  const captured = new Set<number>()
  handle!.setPointerCapture = vi.fn((id: number) => {
    captured.add(id)
  })
  handle!.hasPointerCapture = vi.fn((id: number) => captured.has(id))
  handle!.releasePointerCapture = vi.fn((id: number) => {
    captured.delete(id)
  })

  // Right-click and non-primary pointerdown must not enter drag or mount shield
  act(() => {
    handle!.dispatchEvent(
      createPointerLikeEvent("pointerdown", {
        button: 2,
        clientX: 400,
        pointerId: 7,
        isPrimary: true,
      }),
    )
  })
  expect(
    root.container.querySelector('[data-slot="preview-pointer-shield"]'),
  ).toBeNull()
  expect(handle!.setPointerCapture).not.toHaveBeenCalled()

  act(() => {
    handle!.dispatchEvent(
      createPointerLikeEvent("pointerdown", {
        button: 0,
        clientX: 400,
        pointerId: 8,
        isPrimary: false,
      }),
    )
  })
  expect(
    root.container.querySelector('[data-slot="preview-pointer-shield"]'),
  ).toBeNull()
  expect(handle!.setPointerCapture).not.toHaveBeenCalled()

  // Primary pointerdown enters drag and mounts pointer shield
  act(() => {
    handle!.dispatchEvent(
      createPointerLikeEvent("pointerdown", {
        button: 0,
        clientX: 400,
        pointerId: 1,
        isPrimary: true,
      }),
    )
  })
  expect(
    root.container.querySelector('[data-slot="preview-pointer-shield"]'),
  ).not.toBeNull()

  // lostpointercapture cleans up drag state and unmounts pointer shield
  captured.delete(1)
  act(() => {
    handle!.dispatchEvent(
      createPointerLikeEvent("lostpointercapture", { pointerId: 1 }),
    )
  })
  expect(
    root.container.querySelector('[data-slot="preview-pointer-shield"]'),
  ).toBeNull()

  // window blur while dragging also tears down drag state and releases capture
  act(() => {
    handle!.dispatchEvent(
      createPointerLikeEvent("pointerdown", {
        button: 0,
        clientX: 400,
        pointerId: 2,
        isPrimary: true,
      }),
    )
  })
  expect(
    root.container.querySelector('[data-slot="preview-pointer-shield"]'),
  ).not.toBeNull()

  act(() => {
    window.dispatchEvent(new Event("blur"))
  })
  expect(
    root.container.querySelector('[data-slot="preview-pointer-shield"]'),
  ).toBeNull()
  expect(handle!.releasePointerCapture).toHaveBeenCalledWith(2)
})

it("updates frozen iframe src when ComponentPreview name changes without remounting while keeping src frozen on override changes", async ({
  onTestFinished,
}) => {
  const root = createTestRoot()
  onTestFinished(() => {
    root.unmount()
  })

  await root.render(<ComponentPreview name="adaptive-demo" eager />)

  const getIframe = () =>
    root.container.querySelector<HTMLIFrameElement>(
      '[data-slot="component-preview-iframe"]',
    )
  const initialSrc = getIframe()?.getAttribute("src")
  expect(initialSrc).toBe(
    "/preview/adaptive-demo?theme=light&dir=ltr&input=auto",
  )

  // Switching breakpoint preset must NOT reload/change iframe src
  const smButton = Array.from(root.container.querySelectorAll("button")).find(
    (btn) => btn.textContent?.trim() === "sm",
  )
  expect(smButton).toBeDefined()
  act(() => {
    smButton!.click()
  })
  expect(getIframe()?.getAttribute("src")).toBe(initialSrc)

  // Re-rendering with a different name prop updates data-demo, new-tab link, and iframe src
  await root.render(<ComponentPreview name="navbar-demo" eager />)

  expect(
    root.container
      .querySelector('[data-slot="component-preview"]')
      ?.getAttribute("data-demo"),
  ).toBe("navbar-demo")
  expect(getIframe()?.getAttribute("src")).toBe(
    "/preview/navbar-demo?theme=light&dir=ltr&input=auto",
  )
  expect(
    root.container
      .querySelector('a[aria-label="Open preview in new tab"]')
      ?.getAttribute("href"),
  ).toBe("/preview/navbar-demo?theme=light&dir=ltr&input=auto")
})
