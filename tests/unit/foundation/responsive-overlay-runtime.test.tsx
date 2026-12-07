import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  OverlaySlotsProvider,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveOverlayCloseButton,
  useOverlayShowCloseButton,
  useOverlaySlotActions,
  useOverlaySlotElements,
  useOverlaySlots,
  useResponsiveOverlayController,
  type OverlaySlotActionsContextValue,
  type OverlaySlotElementsContextValue,
  type OverlaySlotsContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import {
  createOverlayChangeEventDetails,
  useInlineTriggerRegistry,
  type InlineTriggerRegistry,
} from "@/lib/responsive-overlay-helpers"

describe("OverlaySlotsProvider split contexts", () => {
  it("exposes independent elements, showCloseButton config, and stable actions readers", () => {
    const registerTitle = vi.fn(() => () => {})
    const registerLeading = vi.fn(() => () => {})
    const registerTrailing = vi.fn(() => () => {})

    const outside: {
      elements: OverlaySlotElementsContextValue | null
      showClose: boolean | null
      actions: OverlaySlotActionsContextValue | null
    } = {
      elements: { leadingSlot: null, trailingSlot: null },
      showClose: true,
      actions: {},
    }

    const fromProps: {
      elements: OverlaySlotElementsContextValue | null
      disabledElements: OverlaySlotElementsContextValue | null
      showClose: boolean | null
      actions: OverlaySlotActionsContextValue | null
    } = {
      elements: null,
      disabledElements: { leadingSlot: null, trailingSlot: null },
      showClose: null,
      actions: null,
    }

    const fromValue: {
      elements: OverlaySlotElementsContextValue | null
      showClose: boolean | null
      actions: OverlaySlotActionsContextValue | null
      combined: OverlaySlotsContextValue | null
    } = {
      elements: null,
      showClose: null,
      actions: null,
      combined: null,
    }

    const explicitValue: OverlaySlotsContextValue = {
      leadingSlot: null,
      trailingSlot: null,
      showCloseButton: false,
      registerTitle,
      registerLeading,
      registerTrailing,
    }

    function Probe({
      onRead,
    }: {
      readonly onRead: (reading: {
        readonly elements: OverlaySlotElementsContextValue | null
        readonly disabledElements: OverlaySlotElementsContextValue | null
        readonly showClose: boolean | null
        readonly actions: OverlaySlotActionsContextValue | null
        readonly combined: OverlaySlotsContextValue | null
      }) => void
    }) {
      onRead({
        elements: useOverlaySlotElements(),
        disabledElements: useOverlaySlotElements(false),
        showClose: useOverlayShowCloseButton(),
        actions: useOverlaySlotActions(),
        combined: useOverlaySlots(),
      })
      return null
    }

    renderToString(
      <>
        <Probe
          onRead={(r) => {
            outside.elements = r.elements
            outside.showClose = r.showClose
            outside.actions = r.actions
          }}
        />
        <OverlaySlotsProvider
          showCloseButton={true}
          registerTitle={registerTitle}
          registerLeading={registerLeading}
          registerTrailing={registerTrailing}
        >
          <Probe
            onRead={(r) => {
              fromProps.elements = r.elements
              fromProps.disabledElements = r.disabledElements
              fromProps.showClose = r.showClose
              fromProps.actions = r.actions
            }}
          />
        </OverlaySlotsProvider>
        <OverlaySlotsProvider value={explicitValue}>
          <Probe
            onRead={(r) => {
              fromValue.elements = r.elements
              fromValue.showClose = r.showClose
              fromValue.actions = r.actions
              fromValue.combined = r.combined
            }}
          />
        </OverlaySlotsProvider>
      </>,
    )

    expect(outside.elements).toBeNull()
    expect(outside.showClose).toBeNull()
    expect(outside.actions).toBeNull()

    expect(fromProps.elements).toEqual({
      leadingSlot: null,
      trailingSlot: null,
    })
    expect(fromProps.disabledElements).toBeNull()
    expect(fromProps.showClose).toBe(true)
    expect(fromProps.actions).toEqual({
      registerTitle,
      registerLeading,
      registerTrailing,
    })

    expect(fromValue.elements).toEqual({
      leadingSlot: null,
      trailingSlot: null,
    })
    expect(fromValue.showClose).toBe(false)
    expect(fromValue.actions).toEqual({
      registerTitle,
      registerLeading,
      registerTrailing,
    })
    expect(fromValue.combined).toBe(explicitValue)
  })
})

describe("ResponsiveOverlayCloseButton and ResponsiveAdaptedOverlayHeader hardening", () => {
  it("wraps consumer closeIcon in a decorative aria-hidden wrapper while preserving sr-only Close label", () => {
    const html = renderToString(
      <ResponsiveOverlayCloseButton
        surface="dialog"
        closeIcon={<span data-testid="custom-x">✕</span>}
      />,
    )
    expect(html).toMatch(
      /<span[^>]*aria-hidden="true"[^>]*class="contents"[^>]*><span data-testid="custom-x">✕<\/span><\/span>/,
    )
    expect(html).toContain('<span class="sr-only">Close</span>')
  })

  it("applies symmetric px-12 on vertical Drawers, pe-14 on left Drawers, pe-12 on right Drawers, and logical md:text-start", () => {
    const html = renderToString(
      <>
        <ResponsiveAdaptedOverlayHeader
          surface="drawer"
          edge="bottom"
          clearCloseButton={true}
          data-testid="drawer-bottom-close"
        >
          Bottom
        </ResponsiveAdaptedOverlayHeader>
        <ResponsiveAdaptedOverlayHeader
          surface="drawer"
          edge="top"
          clearCloseButton={true}
          data-testid="drawer-top-close"
        >
          Top
        </ResponsiveAdaptedOverlayHeader>
        <ResponsiveAdaptedOverlayHeader
          surface="drawer"
          edge="left"
          clearCloseButton={true}
          data-testid="drawer-left-close"
        >
          Left
        </ResponsiveAdaptedOverlayHeader>
        <ResponsiveAdaptedOverlayHeader
          surface="drawer"
          edge="right"
          clearCloseButton={true}
          data-testid="drawer-right-close"
        >
          Right
        </ResponsiveAdaptedOverlayHeader>
        <ResponsiveAdaptedOverlayHeader
          surface="drawer"
          edge="bottom"
          clearCloseButton={false}
          data-testid="drawer-bottom-no-close"
        >
          No close
        </ResponsiveAdaptedOverlayHeader>
      </>,
    )

    const getTag = (testId: string) =>
      new RegExp(`<div[^>]*data-testid="${testId}"[^>]*>`).exec(html)?.[0] ?? ""

    const bottomClose = getTag("drawer-bottom-close")
    expect(bottomClose).toContain("md:text-start")
    expect(bottomClose).not.toContain("md:text-left")
    expect(bottomClose).toMatch(/\bpx-12\b/)
    expect(bottomClose).not.toMatch(/\bpe-12\b/)

    const topClose = getTag("drawer-top-close")
    expect(topClose).toContain("md:text-start")
    expect(topClose).toMatch(/\bpx-12\b/)

    const leftClose = getTag("drawer-left-close")
    expect(leftClose).toContain("md:text-start")
    expect(leftClose).toMatch(/\bpe-14\b/)
    expect(leftClose).not.toMatch(/\bpx-12\b/)

    const rightClose = getTag("drawer-right-close")
    expect(rightClose).toContain("md:text-start")
    expect(rightClose).toMatch(/\bpe-12\b/)

    const bottomNoClose = getTag("drawer-bottom-no-close")
    expect(bottomNoClose).toContain("md:text-start")
    expect(bottomNoClose).not.toMatch(/\bpx-12\b/)
    expect(bottomNoClose).not.toMatch(/\bpe-12\b/)
  })
})

describe("useInlineTriggerRegistry external store", () => {
  it("tracks mounted inline trigger IDs via an external store without root useState updates", () => {
    const captured: { current: InlineTriggerRegistry | null } = {
      current: null,
    }

    function RegistryProbe() {
      captured.current = useInlineTriggerRegistry()
      return null
    }

    renderToString(<RegistryProbe />)
    const registry = captured.current
    expect(registry).not.toBeNull()
    expect(registry!.getSnapshot()).toEqual([])
    expect(registry!.getServerSnapshot()).toEqual([])

    const listener = vi.fn()
    const unsubscribe = registry!.subscribe(listener)

    const unregisterA = registry!.registerInlineTrigger("inline-a")
    expect(registry!.getSnapshot()).toEqual(["inline-a"])
    expect(Object.isFrozen(registry!.getSnapshot())).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    // Duplicate registration is a no-op
    const unregisterADup = registry!.registerInlineTrigger("inline-a")
    expect(registry!.getSnapshot()).toEqual(["inline-a"])
    expect(listener).toHaveBeenCalledTimes(1)

    const unregisterB = registry!.registerInlineTrigger("inline-b")
    expect(registry!.getSnapshot()).toEqual(["inline-a", "inline-b"])
    expect(listener).toHaveBeenCalledTimes(2)

    unregisterA()
    expect(registry!.getSnapshot()).toEqual(["inline-b"])
    expect(listener).toHaveBeenCalledTimes(3)

    // Unregistering already-removed ID is a no-op
    unregisterADup()
    expect(listener).toHaveBeenCalledTimes(3)

    unsubscribe()
    unregisterB()
    expect(registry!.getSnapshot()).toEqual([])
    expect(listener).toHaveBeenCalledTimes(3)
    expect(registry!.getServerSnapshot()).toEqual([])
  })
})

describe("useResponsiveOverlayController handle hardening", () => {
  it("resolves handle-backed uncontrolled defaultOpen as open on initial render without Commit-2 flash", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const unregister = handle.registerTrigger("eager-1", {
      payload: { label: "Eager" },
    })

    function Probe() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ReturnType<typeof createOverlayChangeEventDetails>,
        { readonly label: string }
      >({
        responsive: { base: "drawer", md: "dialog" },
        nativeSurface: "dialog",
        defaultOpen: true,
        defaultTriggerId: "eager-1",
        handle,
        defaultModal: true,
      })
      return (
        <output
          data-open={String(controller.open)}
          data-trigger={controller.triggerId ?? ""}
          data-payload={controller.payload?.label ?? ""}
        />
      )
    }

    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <Probe />
      </ResponsiveProvider>,
    )
    expect(html).toContain('data-open="true"')
    expect(html).toContain('data-trigger="eager-1"')
    expect(html).toContain('data-payload="Eager"')

    // Handle itself was not mutated during SSR render
    expect(handle.isOpen).toBe(false)
    unregister()
  })

  it("derives handle-backed uncontrolled open as false synchronously when disabled or resetUncontrolledOpenOnNative applies", () => {
    const disabledHandle = createResponsiveOverlayHandle<string>()
    disabledHandle.openWithPayload("opened-before-disabled")

    function DisabledHandleProbe() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ReturnType<typeof createOverlayChangeEventDetails>,
        string
      >({
        responsive: { base: "drawer", md: "dialog" },
        nativeSurface: "dialog",
        handle: disabledHandle,
        disabled: true,
        defaultModal: true,
      })
      return <output data-open={String(controller.open)} />
    }

    const disabledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <DisabledHandleProbe />
      </ResponsiveProvider>,
    )
    expect(disabledHtml).toContain('data-open="false"')

    const nativeResetHandle = createResponsiveOverlayHandle<string>()
    nativeResetHandle.openWithPayload("opened-before-native")

    function NativeResetHandleProbe() {
      const controller = useResponsiveOverlayController<
        "menubar" | "drawer" | "sheet",
        ReturnType<typeof createOverlayChangeEventDetails>,
        string
      >({
        responsive: { base: "drawer", md: "menubar" },
        nativeSurface: "menubar",
        handle: nativeResetHandle,
        resetUncontrolledOpenOnNative: true,
        defaultModal: true,
      })
      return <output data-open={String(controller.open)} />
    }

    const nativeResetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NativeResetHandleProbe />
      </ResponsiveProvider>,
    )
    expect(nativeResetHtml).toContain('data-open="false"')
  })

  it("does not mutate committed handle payload, activeTriggerId, or openedWithoutTrigger when controlled open={false} ignores open requests", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()
    const cleanupA = handle.registerTrigger("t-a", { payload: { id: "A" } })
    const cleanupB = handle.registerTrigger("t-b", { payload: { id: "B" } })

    // Seed prior committed metadata on handle while closed
    handle.syncState({
      open: false,
      activeTriggerId: "t-a",
      openedWithoutTrigger: false,
      payload: { id: "A" },
    })

    const onOpenChange = vi.fn()
    const captured: {
      onOpenChange?: (
        open: boolean,
        details: ReturnType<typeof createOverlayChangeEventDetails>,
      ) => void
    } = {}

    function ControlledClosedProbe() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ReturnType<typeof createOverlayChangeEventDetails>,
        { readonly id: string }
      >({
        responsive: { base: "drawer", md: "dialog" },
        nativeSurface: "dialog",
        open: false,
        onOpenChange,
        handle,
        defaultModal: true,
      })
      captured.onOpenChange = controller.onOpenChange
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <ControlledClosedProbe />
      </ResponsiveProvider>,
    )

    const metaListener = vi.fn()
    const unsub = handle.subscribeTriggerMeta(metaListener)

    // Trigger B requests open, parent does not cancel and ignores (keeps open=false)
    const triggerBEl = { id: "t-b" } as unknown as Element
    captured.onOpenChange!(
      true,
      createOverlayChangeEventDetails({
        reason: "trigger-press",
        trigger: triggerBEl,
      }),
    )

    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(metaListener).toHaveBeenCalledTimes(0)
    expect(handle.getSnapshot()).toMatchObject({
      open: false,
      activeTriggerId: "t-a",
      openedWithoutTrigger: false,
      payload: { id: "A" },
    })

    unsub()
    cleanupA()
    cleanupB()
  })
})
