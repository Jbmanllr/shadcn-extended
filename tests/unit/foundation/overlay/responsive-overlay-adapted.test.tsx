import fs from "node:fs"
import path from "node:path"
import {
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react"
import { renderToString } from "react-dom/server"
import { registryItemCssSchema } from "shadcn/schema"
import { describe, expect, it, vi } from "vitest"

import { Dialog, DialogClose, DialogTitle } from "@/components/ui/dialog"
import { Drawer } from "@/components/ui/drawer"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { Sheet } from "@/components/ui/sheet"
import * as ResponsiveOverlayModule from "@/components/ui/responsive-overlay"
import {
  OverlaySlotsProvider,
  ResponsiveAdaptedOverlayContent,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayCloseButton,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  ResponsiveSyncedOverlayText,
  createOverlayChangeEventDetails,
  getOverlayPrimitiveHandle,
  resolveOverlayChildren,
  useOptionalResponsiveOverlayOpen,
  useOverlayShowCloseButton,
  useOverlaySlotActions,
  useOverlaySlotElements,
  useResolvedAdaptedEdge,
  useResolvedOverlayTrigger,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  useUnanchoredOverlayController,
  type OverlaySlotActionsContextValue,
  type OverlaySlotElementsContextValue,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("ResponsiveOverlayProvider split contexts, controller options, OverlaySlotsProvider, and adapted edge/chrome", () => {
  it("preserves exact actions/meta/resolved identities in ResponsiveOverlayProvider and exposes split open-state hooks", () => {
    const results = {
      outsideOpen: true as boolean | null,
      insideOpen: null as boolean | null,
      requiredOpen: false,
      actionsIdentityMatches: false,
      metaIdentityMatches: false,
      resolvedIdentityMatches: false,
    }

    function OutsideProbe({
      onRead,
    }: {
      readonly onRead: (value: boolean | null) => void
    }) {
      onRead(useOptionalResponsiveOverlayOpen())
      return null
    }

    function InsideProbe({
      expected,
      onRead,
    }: {
      readonly expected: ResponsiveOverlayContextValue<
        "dialog" | "drawer" | "sheet"
      >
      readonly onRead: (snapshot: {
        readonly insideOpen: boolean | null
        readonly requiredOpen: boolean
        readonly actionsIdentityMatches: boolean
        readonly metaIdentityMatches: boolean
        readonly resolvedIdentityMatches: boolean
      }) => void
    }) {
      const actionsCtx = useResponsiveOverlayActions()
      const surfaceCtx = useResponsiveOverlaySurface()
      onRead({
        insideOpen: useOptionalResponsiveOverlayOpen(),
        requiredOpen: useResponsiveOverlayOpen(),
        actionsIdentityMatches: actionsCtx.actions === expected.actions,
        metaIdentityMatches: actionsCtx.meta === expected.meta,
        resolvedIdentityMatches:
          surfaceCtx.resolved === expected.state.resolved,
      })
      return null
    }

    function ProviderProbe() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet"
      >({
        responsive: "md",
        nativeSurface: "dialog",
        defaultOpen: true,
        defaultModal: true,
      })
      return (
        <>
          <OutsideProbe
            onRead={(value) => {
              results.outsideOpen = value
            }}
          />
          <ResponsiveOverlayProvider value={controller.contextValue}>
            <InsideProbe
              expected={controller.contextValue}
              onRead={(snapshot) => {
                Object.assign(results, snapshot)
              }}
            />
          </ResponsiveOverlayProvider>
        </>
      )
    }

    renderToString(<ProviderProbe />)
    expect(results.outsideOpen).toBeNull()
    expect(results.insideOpen).toBe(true)
    expect(results.requiredOpen).toBe(true)
    expect(results.actionsIdentityMatches).toBe(true)
    expect(results.metaIdentityMatches).toBe(true)
    expect(results.resolvedIdentityMatches).toBe(true)
  })

  it("supports disabled and resetUncontrolledOpenOnNative options in useResponsiveOverlayController", () => {
    const onOpenChange = vi.fn()
    type MenubarController = ReturnType<
      typeof useResponsiveOverlayController<"menubar" | "drawer" | "sheet">
    >
    const controllerBox: { current: MenubarController | null } = {
      current: null,
    }

    function DisabledProbe({
      onCapture,
    }: {
      readonly onCapture: (controller: MenubarController) => void
    }) {
      const controller = useResponsiveOverlayController<
        "menubar" | "drawer" | "sheet"
      >({
        responsive: { base: "drawer", md: "menubar" },
        nativeSurface: "menubar",
        defaultOpen: true,
        disabled: true,
        onOpenChange,
        defaultModal: true,
      })
      onCapture(controller)
      return <output data-open={String(controller.open)} />
    }

    const disabledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <DisabledProbe
          onCapture={(controller) => {
            controllerBox.current = controller
          }}
        />
      </ResponsiveProvider>,
    )
    const disabledController = controllerBox.current
    expect(disabledHtml).toContain('data-open="false"')
    expect(disabledController!.open).toBe(false)

    // Opening while disabled cancels details and skips consumer onOpenChange
    const details = createOverlayChangeEventDetails({ reason: "trigger-press" })
    disabledController!.onOpenChange(true, details)
    expect(details.isCanceled).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(disabledController!.contextValue.actions.setOpen(true)).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()

    function NativeResetProbe({ open }: { readonly open?: boolean }) {
      const controller = useResponsiveOverlayController<
        "menubar" | "drawer" | "sheet"
      >({
        responsive: { base: "drawer", md: "menubar" },
        nativeSurface: "menubar",
        open,
        defaultOpen: open === undefined ? true : undefined,
        resetUncontrolledOpenOnNative: true,
        defaultModal: true,
      })
      return (
        <output
          data-surface={controller.resolved.surface}
          data-open={String(controller.open)}
        />
      )
    }

    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <NativeResetProbe />
      </ResponsiveProvider>,
    )
    expect(mobileHtml).toContain('data-surface="drawer"')
    expect(mobileHtml).toContain('data-open="true"')

    const desktopUncontrolledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NativeResetProbe />
      </ResponsiveProvider>,
    )
    expect(desktopUncontrolledHtml).toContain('data-surface="menubar"')
    expect(desktopUncontrolledHtml).toContain('data-open="false"')

    // Controlled open={true} on Native Surface is preserved even with resetUncontrolledOpenOnNative
    const desktopControlledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NativeResetProbe open={true} />
      </ResponsiveProvider>,
    )
    expect(desktopControlledHtml).toContain('data-surface="menubar"')
    expect(desktopControlledHtml).toContain('data-open="true"')
  })

  it("provides OverlaySlotsProvider split contexts and drives shared Sheet header close-clearance with consumer cn() precedence", () => {
    interface SlotsReading {
      readonly elements: OverlaySlotElementsContextValue | null
      readonly showCloseButton: boolean | null
      readonly actions: OverlaySlotActionsContextValue | null
    }
    const slotSnapshots: {
      outside: SlotsReading | null
      shown: SlotsReading | null
      hidden: SlotsReading | null
    } = {
      outside: null,
      shown: null,
      hidden: null,
    }
    const registerLeading = vi.fn(() => () => {})

    function SlotsProbe({
      onRead,
    }: {
      readonly onRead: (slots: SlotsReading) => void
    }) {
      onRead({
        elements: useOverlaySlotElements(),
        showCloseButton: useOverlayShowCloseButton(),
        actions: useOverlaySlotActions(),
      })
      return null
    }

    const html = renderToString(
      <>
        <SlotsProbe
          onRead={(slots) => {
            slotSnapshots.outside = slots
          }}
        />
        <OverlaySlotsProvider
          showCloseButton={true}
          registerLeading={registerLeading}
        >
          <SlotsProbe
            onRead={(slots) => {
              slotSnapshots.shown = slots
            }}
          />
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            data-testid="sheet-header-default-clear"
          >
            Title
          </ResponsiveAdaptedOverlayHeader>
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            className="pe-4"
            data-testid="sheet-header-consumer-override"
          >
            Override
          </ResponsiveAdaptedOverlayHeader>
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            clearCloseButton={false}
            data-testid="sheet-header-opt-out"
          >
            No close
          </ResponsiveAdaptedOverlayHeader>
        </OverlaySlotsProvider>
        <OverlaySlotsProvider
          showCloseButton={false}
          registerLeading={registerLeading}
        >
          <SlotsProbe
            onRead={(slots) => {
              slotSnapshots.hidden = slots
            }}
          />
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            data-testid="sheet-header-provider-false"
          >
            Hidden close
          </ResponsiveAdaptedOverlayHeader>
        </OverlaySlotsProvider>
      </>,
    )

    expect(slotSnapshots.outside).toEqual({
      elements: null,
      showCloseButton: null,
      actions: null,
    })
    expect(slotSnapshots.shown).toEqual({
      elements: { leadingSlot: null, trailingSlot: null },
      showCloseButton: true,
      actions: {
        registerTitle: undefined,
        registerLeading,
        registerTrailing: undefined,
      },
    })
    expect(slotSnapshots.hidden).toEqual({
      elements: { leadingSlot: null, trailingSlot: null },
      showCloseButton: false,
      actions: {
        registerTitle: undefined,
        registerLeading,
        registerTrailing: undefined,
      },
    })

    const defaultHeader =
      /<div[^>]*data-testid="sheet-header-default-clear"[^>]*>/.exec(html)?.[0]
    expect(defaultHeader).toContain('data-has-close=""')
    expect(defaultHeader).toContain("pe-12")

    const overrideHeader =
      /<div[^>]*data-testid="sheet-header-consumer-override"[^>]*>/.exec(
        html,
      )?.[0]
    expect(overrideHeader).toContain('data-has-close=""')
    expect(overrideHeader).toContain("pe-4")
    expect(overrideHeader).not.toContain("pe-12")

    const optOutHeader =
      /<div[^>]*data-testid="sheet-header-opt-out"[^>]*>/.exec(html)?.[0]
    expect(optOutHeader).not.toContain("data-has-close")
    expect(optOutHeader).not.toContain("pe-12")

    const providerFalseHeader =
      /<div[^>]*data-testid="sheet-header-provider-false"[^>]*>/.exec(html)?.[0]
    expect(providerFalseHeader).not.toContain("data-has-close")
    expect(providerFalseHeader).not.toContain("pe-12")
  })

  it("resolves defaultEdge consistently via useResolvedAdaptedEdge including ResponsiveAdaptedOverlayTrigger and generalizes ResponsiveOverlayCloseButton", () => {
    const edges = {
      drawerDefault: "",
      drawerExplicit: "",
      sheetDefault: "",
    }

    function EdgeProbe({
      onRead,
    }: {
      readonly onRead: (next: {
        readonly drawerDefault: string
        readonly drawerExplicit: string
        readonly sheetDefault: string
      }) => void
    }) {
      onRead({
        drawerDefault: useResolvedAdaptedEdge("drawer", undefined),
        drawerExplicit: useResolvedAdaptedEdge("drawer", "top"),
        sheetDefault: useResolvedAdaptedEdge("sheet", undefined),
      })
      return null
    }

    const html = renderToString(
      <ResponsiveProvider defaultEdge={{ drawer: "left", sheet: "left" }}>
        <EdgeProbe
          onRead={(next) => {
            Object.assign(edges, next)
          }}
        />
        <Drawer>
          <ResponsiveAdaptedOverlayTrigger
            surface="drawer"
            edge={undefined}
            data-testid="adapted-drawer-trigger"
          >
            Open Drawer
          </ResponsiveAdaptedOverlayTrigger>
        </Drawer>
        <Sheet>
          <ResponsiveAdaptedOverlayTrigger
            surface="sheet"
            edge={undefined}
            data-testid="adapted-sheet-trigger"
          >
            Open Sheet
          </ResponsiveAdaptedOverlayTrigger>
        </Sheet>
        <ResponsiveOverlayCloseButton
          surface="panel"
          data-testid="panel-close-btn"
          closeIcon={<span data-custom-icon="">X</span>}
        />
      </ResponsiveProvider>,
    )

    expect(edges.drawerDefault).toBe("left")
    expect(edges.drawerExplicit).toBe("top")
    expect(edges.sheetDefault).toBe("left")

    const drawerTrigger =
      /<button[^>]*data-testid="adapted-drawer-trigger"[^>]*>/.exec(html)?.[0]
    expect(drawerTrigger).toContain('data-surface="drawer"')
    expect(drawerTrigger).toContain('data-edge="left"')

    const sheetTrigger =
      /<button[^>]*data-testid="adapted-sheet-trigger"[^>]*>/.exec(html)?.[0]
    expect(sheetTrigger).toContain('data-surface="sheet"')
    expect(sheetTrigger).toContain('data-edge="left"')

    const panelClose = /<button[^>]*data-testid="panel-close-btn"[^>]*>/.exec(
      html,
    )?.[0]
    expect(panelClose).toContain("any-pointer-coarse:after:content")
    expect(html).toContain('data-custom-icon=""')

    // Prune retired OVERLAY_SHEET_CLOSE_BUTTON_RENDER and dead zero-caller barrel re-exports
    expect("OVERLAY_SHEET_CLOSE_BUTTON_RENDER" in ResponsiveOverlayModule).toBe(
      false,
    )
    expect("getRenderElementId" in ResponsiveOverlayModule).toBe(false)
    expect("useAnchoredNativeTriggerGuard" in ResponsiveOverlayModule).toBe(
      false,
    )
  })
})

describe("Wave 2A shared overlay DRY helpers", () => {
  it("getOverlayPrimitiveHandle lazily creates/caches handles only when defined and active", () => {
    const createSpy = vi.fn(() => ({ id: "dialog-handle" }))

    expect(
      getOverlayPrimitiveHandle(undefined, "dialog", createSpy),
    ).toBeUndefined()
    expect(createSpy).not.toHaveBeenCalled()

    const handle = createResponsiveOverlayHandle<string>()
    expect(
      getOverlayPrimitiveHandle(handle, "dialog", createSpy, false),
    ).toBeUndefined()
    expect(createSpy).not.toHaveBeenCalled()

    const first = getOverlayPrimitiveHandle(handle, "dialog", createSpy)
    const second = getOverlayPrimitiveHandle(handle, "dialog", createSpy, true)
    expect(first).toEqual({ id: "dialog-handle" })
    expect(second).toBe(first)
    expect(createSpy).toHaveBeenCalledTimes(1)
  })

  it("resolveOverlayChildren returns static nodes verbatim and evaluates payload render functions", () => {
    const staticNode = <span data-static="">Hello</span>
    expect(resolveOverlayChildren(staticNode, { id: 1 })).toBe(staticNode)

    const renderFn = vi.fn(
      ({
        payload,
      }: {
        readonly payload: { readonly id: number } | undefined
      }) => (payload ? `row-${payload.id}` : "empty"),
    )
    expect(resolveOverlayChildren(renderFn, { id: 42 })).toBe("row-42")
    expect(resolveOverlayChildren(renderFn, undefined)).toBe("empty")
    expect(renderFn).toHaveBeenCalledTimes(2)
  })

  it("useUnanchoredOverlayController wires native, drawer, and sheet handles strictly on their active Surface", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const nativeStub = {
      open: vi.fn(),
      openWithPayload: vi.fn(),
      close: vi.fn(),
    }
    const getNativeHandle = vi.fn(() => nativeStub)

    type Captured = {
      readonly surface: string
      readonly hasNative: boolean
      readonly hasDrawer: boolean
      readonly hasSheet: boolean
    }
    const observedBox: { current: Captured | null } = { current: null }

    function Probe({
      ssrBreakpoint,
      withNativeFactory = true,
      onCapture,
    }: {
      readonly ssrBreakpoint: "base" | "sm" | "md"
      readonly withNativeFactory?: boolean
      readonly onCapture: (next: Captured) => void
    }) {
      return (
        <ResponsiveProvider ssrBreakpoint={ssrBreakpoint}>
          <InnerProbe
            withNativeFactory={withNativeFactory}
            onCapture={onCapture}
          />
        </ResponsiveProvider>
      )
    }

    function InnerProbe({
      withNativeFactory,
      onCapture,
    }: {
      readonly withNativeFactory: boolean
      readonly onCapture: (next: Captured) => void
    }) {
      const result = useUnanchoredOverlayController({
        responsive: { base: "drawer", sm: "sheet", md: "dialog" },
        nativeSurface: "dialog",
        defaultModal: true,
        handle,
        getNativeHandle: withNativeFactory ? getNativeHandle : undefined,
      })
      onCapture({
        surface: result.controller.resolved.surface,
        hasNative: result.nativeHandle === nativeStub,
        hasDrawer: result.drawerHandle !== undefined,
        hasSheet: result.sheetHandle !== undefined,
      })
      return null
    }

    const capture = (next: Captured) => {
      observedBox.current = next
    }

    renderToString(<Probe ssrBreakpoint="md" onCapture={capture} />)
    expect(observedBox.current).toEqual({
      surface: "dialog",
      hasNative: true,
      hasDrawer: false,
      hasSheet: false,
    })
    expect(getNativeHandle).toHaveBeenCalledTimes(1)

    renderToString(<Probe ssrBreakpoint="base" onCapture={capture} />)
    expect(observedBox.current).toEqual({
      surface: "drawer",
      hasNative: false,
      hasDrawer: true,
      hasSheet: false,
    })
    expect(getNativeHandle).toHaveBeenCalledTimes(1)

    renderToString(
      <Probe
        ssrBreakpoint="sm"
        withNativeFactory={false}
        onCapture={capture}
      />,
    )
    expect(observedBox.current).toEqual({
      surface: "sheet",
      hasNative: false,
      hasDrawer: false,
      hasSheet: true,
    })
  })

  it("useResolvedOverlayTrigger throws outside root without handle, honors hasRootContext, and isolates detached handle surface", () => {
    type DialogSurface = "dialog" | "drawer" | "sheet"
    const isDialogSurface = (
      value: string | null | undefined,
    ): value is DialogSurface =>
      value === "dialog" || value === "drawer" || value === "sheet"

    function TriggerProbe({
      handle,
      id,
      hasRootContext,
    }: {
      readonly handle?: ReturnType<typeof createResponsiveOverlayHandle<string>>
      readonly id?: string
      readonly hasRootContext?: boolean
    }) {
      const resolved = useResolvedOverlayTrigger<DialogSurface, string>({
        handle,
        id,
        payload: "row-1",
        ref: undefined,
        isSurface: isDialogSurface,
        fallbackSurface: "dialog",
        missingRootMessage: "Missing dialog root.",
        hasRootContext,
      })
      return (
        <output
          data-surface={resolved.surface}
          data-edge={resolved.edge ?? "none"}
          data-id={resolved.triggerId ?? "none"}
          data-detached={String(resolved.isDetached)}
        />
      )
    }

    expect(() => renderToString(<TriggerProbe />)).toThrow(
      "Missing dialog root.",
    )

    function ParentSheet({ children }: { readonly children: ReactNode }) {
      const controller = useResponsiveOverlayController<DialogSurface>({
        responsive: { base: { surface: "sheet", edge: "left" } },
        nativeSurface: "dialog",
        defaultModal: true,
      })
      return (
        <ResponsiveOverlayProvider value={controller.contextValue}>
          {children}
        </ResponsiveOverlayProvider>
      )
    }

    // Inline trigger inside sheet provider reads parent surface & edge
    const inlineHtml = renderToString(
      <ParentSheet>
        <TriggerProbe id="inline-btn" />
      </ParentSheet>,
    )
    expect(inlineHtml).toContain('data-surface="sheet"')
    expect(inlineHtml).toContain('data-edge="left"')
    expect(inlineHtml).toContain('data-id="inline-btn"')
    expect(inlineHtml).toContain('data-detached="false"')

    // Explicit hasRootContext={false} rejects foreign overlay provider without handle
    expect(() =>
      renderToString(
        <ParentSheet>
          <TriggerProbe hasRootContext={false} />
        </ParentSheet>,
      ),
    ).toThrow("Missing dialog root.")

    // Detached handle trigger ignores parent sheet provider and reads its own handle
    const handle = createResponsiveOverlayHandle<string>()
    handle.setActiveSurface("drawer", "top")
    const ssrHandle = {
      ...handle,
      getServerSnapshot: () => handle.getSnapshot(),
      getServerSurfaceSnapshot: () => handle.getSurfaceSnapshot(),
    }
    const detachedHtml = renderToString(
      <ParentSheet>
        <TriggerProbe handle={ssrHandle} id="detached-btn" />
      </ParentSheet>,
    )
    expect(detachedHtml).toContain('data-surface="drawer"')
    expect(detachedHtml).toContain('data-edge="top"')
    expect(detachedHtml).toContain('data-id="detached-btn"')
    expect(detachedHtml).toContain('data-detached="true"')
  })

  it("ResponsiveAdaptedOverlayContent dispatches to Drawer/Sheet shells with resolved showCloseButton and preserves modal", () => {
    const customIcon = <span data-icon="">×</span>
    const drawerEl = ResponsiveAdaptedOverlayContent({
      surface: "drawer",
      edge: "bottom",
      modal: false,
      showCloseButton: { drawer: true, sheet: false },
      closeIcon: customIcon,
      innerDataSlot: "test-inner",
      padUnstructured: true,
      componentName: "TestOverlay",
      children: "Drawer body",
    })
    expect(isValidElement(drawerEl)).toBe(true)
    const typedDrawerEl = drawerEl as ReactElement<Record<string, unknown>>
    expect(typedDrawerEl.type).toBe(ResponsiveDrawerContentShell)
    expect(typedDrawerEl.props.edge).toBe("bottom")
    expect(typedDrawerEl.props.showCloseButton).toBe(true)
    expect(typedDrawerEl.props.closeIcon).toBe(customIcon)
    expect(typedDrawerEl.props.innerDataSlot).toBe("test-inner")
    expect(typedDrawerEl.props.padUnstructured).toBe(true)

    const sheetEl = ResponsiveAdaptedOverlayContent({
      surface: "sheet",
      edge: "left",
      modal: "trap-focus",
      showCloseButton: undefined,
      innerDataSlot: "test-inner",
      componentName: "TestOverlay",
      children: "Sheet body",
    })
    expect(isValidElement(sheetEl)).toBe(true)
    const typedSheetEl = sheetEl as ReactElement<Record<string, unknown>>
    expect(typedSheetEl.type).toBe(ResponsiveSheetContentShell)
    expect(typedSheetEl.props.edge).toBe("left")
    expect(typedSheetEl.props.modal).toBe("trap-focus")
    expect(typedSheetEl.props.showCloseButton).toBe(true)

    // Omitted showCloseButton defaults to false on Drawer
    const defaultDrawerEl = ResponsiveAdaptedOverlayContent({
      surface: "drawer",
      edge: "bottom",
      children: "Default drawer",
    }) as ReactElement<Record<string, unknown>>
    expect(defaultDrawerEl.props.showCloseButton).toBe(false)

    // Renders cleanly under SSR inside real Drawer and Sheet roots
    const ssrHtml = renderToString(
      <>
        <Drawer>
          <ResponsiveAdaptedOverlayContent surface="drawer" edge="bottom">
            Drawer SSR
          </ResponsiveAdaptedOverlayContent>
        </Drawer>
        <Sheet>
          <ResponsiveAdaptedOverlayContent
            surface="sheet"
            edge="right"
            modal={false}
          >
            Sheet SSR
          </ResponsiveAdaptedOverlayContent>
        </Sheet>
      </>,
    )
    expect(typeof ssrHtml).toBe("string")
  })

  it("supports surface='dialog' on ResponsiveOverlayCloseButton, controller bundle on ResponsiveAdaptedOverlayRoot, surface-aware ResponsiveOverlayBody, and ResponsiveSyncedOverlayText", () => {
    function AdaptedControllerRootProbe() {
      const { controller, drawerHandle, sheetHandle } =
        useUnanchoredOverlayController<"sheet" | "drawer">({
          responsive: { base: { surface: "drawer", edge: "left" } },
          nativeSurface: "sheet",
          defaultModal: true,
        })
      return (
        <ResponsiveOverlayProvider value={controller.contextValue}>
          <ResponsiveAdaptedOverlayRoot
            surface={controller.resolved.surface}
            controller={controller}
            drawerHandle={drawerHandle}
            sheetHandle={sheetHandle}
          >
            <ResponsiveAdaptedOverlayTrigger
              surface={controller.resolved.surface}
              edge={controller.resolved.edge}
              data-testid="bundled-trigger"
            >
              Open bundled
            </ResponsiveAdaptedOverlayTrigger>
          </ResponsiveAdaptedOverlayRoot>
        </ResponsiveOverlayProvider>
      )
    }

    const renderSyncedTitle = (props: ComponentProps<typeof DialogTitle>) => (
      <ResponsiveSyncedOverlayText
        as={DialogTitle}
        surface="dialog"
        {...props}
      />
    )
    const syncedTitleElement = renderSyncedTitle({
      className: () => "text-lg",
      render: <h3 id="custom-synced-title" />,
      children: "Synced heading",
    })
    const html = renderToString(
      <>
        <Dialog>
          <DialogClose
            render={
              <ResponsiveOverlayCloseButton
                surface="dialog"
                data-testid="dialog-custom-close"
                closeIcon={<span data-custom-dialog-x="">X</span>}
              />
            }
          />
          {syncedTitleElement}
        </Dialog>
        <AdaptedControllerRootProbe />
        <ResponsiveOverlayBody
          dataSlot="test-body"
          surface="drawer"
          edge="bottom"
          data-testid="drawer-body"
        >
          Drawer
        </ResponsiveOverlayBody>
        <ResponsiveOverlayBody
          dataSlot="test-body"
          surface="sheet"
          edge="right"
          data-testid="sheet-body"
        >
          Sheet
        </ResponsiveOverlayBody>
      </>,
    )

    const dialogCloseBtn =
      /<button[^>]*data-testid="dialog-custom-close"[^>]*>/.exec(html)?.[0]
    expect(dialogCloseBtn).toContain('data-slot="dialog-close"')
    expect(dialogCloseBtn).toContain("top-2")
    expect(dialogCloseBtn).toContain("end-2")
    expect(dialogCloseBtn).toContain("any-pointer-coarse:after:content")
    expect(html).toContain('data-custom-dialog-x=""')
    expect(html).toContain("sr-only")

    const syncedTitle = /<h3[^>]*id="custom-synced-title"[^>]*>/.exec(html)?.[0]
    expect(syncedTitle).toContain('data-surface="dialog"')
    expect(syncedTitle).toContain("text-lg")

    const bundledTrigger =
      /<button[^>]*data-testid="bundled-trigger"[^>]*>/.exec(html)?.[0]
    expect(bundledTrigger).toContain('data-slot="drawer-trigger"')
    expect(bundledTrigger).toContain('data-edge="left"')

    const drawerBody = /<div[^>]*data-testid="drawer-body"[^>]*>/.exec(
      html,
    )?.[0]
    expect(drawerBody).toContain('data-surface="drawer"')
    expect(drawerBody).toContain('data-edge="bottom"')
    expect(drawerBody).toContain("px-4")
    expect(drawerBody).toContain("py-4")

    const sheetBody = /<div[^>]*data-testid="sheet-body"[^>]*>/.exec(html)?.[0]
    expect(sheetBody).toContain('data-surface="sheet"')
    expect(sheetBody).toContain('data-edge="right"')
    expect(sheetBody).toContain("-my-1")
    expect(sheetBody).toContain("first:pt-4")
    expect(sheetBody).toContain("last:pb-4")
  })

  it("declares and mirrors coarse-pointer 44x44px Sheet close ::after CSS without altering existing overlay rules", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/ui/foundation/responsive-overlay.manifest.json",
    )
    const indexCssPath = path.resolve(process.cwd(), "src/index.css")
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly css?: Record<string, unknown>
    }

    const parsed = registryItemCssSchema.safeParse(manifest.css)
    expect(parsed.success).toBe(true)

    expect(
      manifest.css?.[
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])'
      ],
    ).toEqual({ display: "none" })
    expect(
      manifest.css?.['[data-slot="drawer-popup"][data-ending-style]'],
    ).toEqual({
      "transition-property": "transform, opacity, filter",
    })

    const coarseBlock = manifest.css?.["@media (any-pointer: coarse)"] as
      Record<string, Record<string, string>> | undefined
    const sheetCloseAfter =
      coarseBlock?.[
        ':where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after'
      ]
    expect(sheetCloseAfter).toEqual({
      content: '""',
      position: "absolute",
      top: "50%",
      left: "50%",
      width: "100%",
      height: "100%",
      "min-width": "2.75rem",
      "min-height": "2.75rem",
      transform: "translate(-50%, -50%)",
    })

    const normalizedIndexCss = fs
      .readFileSync(indexCssPath, "utf8")
      .replace(/\s+/g, " ")
    expect(normalizedIndexCss).toContain(
      '@media (any-pointer: coarse) { :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {',
    )
    expect(normalizedIndexCss).toContain('content: "";')
    expect(normalizedIndexCss).toContain("min-width: 2.75rem;")
    expect(normalizedIndexCss).toContain("min-height: 2.75rem;")
    expect(normalizedIndexCss).toContain("transform: translate(-50%, -50%);")
  })
})
